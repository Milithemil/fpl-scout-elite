const FPL = "https://fantasy.premierleague.com/api/";

const ALLOWED = [
  /^bootstrap-static\/?$/,
  /^fixtures\/?$/,
  /^leagues-classic\/314\/standings\/?\?page_standings=\d{1,2}$/,
  /^entry\/\d{1,10}\/event\/\d{1,2}\/picks\/?$/,
  /^element-summary\/\d{1,6}\/?$/
];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        service: "FPL Scout Elite",
        database: !!env.DB
      });
    }

    if (url.pathname.startsWith("/api/")) {
      const path = decodeURIComponent(
        url.pathname.slice(5) + url.search
      );

      if (!ALLOWED.some(re => re.test(path))) {
        return new Response("API route not allowed", {
          status: 400
        });
      }

      const key = new Request(
        "https://fpl-edge-cache.invalid/" + path
      );

      const cache = caches.default;
      const hit = await cache.match(key);

      if (hit) return hit;

      try {
        const upstream = await fetch(FPL + path, {
          headers: {
            "Accept": "application/json",
            "User-Agent": "FPL-Scout-Elite/2.0"
          },
          cf: {
            cacheTtl: path.startsWith("entry/") ? 60 : 300,
            cacheEverything: true
          }
        });

        if (!upstream.ok) {
          return new Response(
            "FPL API returned " + upstream.status,
            { status: upstream.status }
          );
        }

        const response = new Response(
          await upstream.text(),
          {
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "public, max-age=60",
              "Access-Control-Allow-Origin": "*"
            }
          }
        );

        ctx.waitUntil(
          cache.put(key, response.clone())
        );

        return response;

      } catch (e) {
        return new Response("FPL API unavailable", {
          status: 502
        });
      }
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(controller, env, ctx) {
    if (!env.DB) return;

    ctx.waitUntil(syncFinishedGameweek(env));
  }
};


async function syncFinishedGameweek(env) {

  const [boot, fixtures] = await Promise.all([
    fetch(FPL + "bootstrap-static/").then(r => r.json()),
    fetch(FPL + "fixtures/").then(r => r.json())
  ]);

  const season = seasonLabel();

  await env.DB.prepare(
    "INSERT OR IGNORE INTO seasons(season_id,label,source) VALUES(?,?,?)"
  ).bind(
    season,
    season,
    "FPL API"
  ).run();


  const teams = (boot.teams || []).map(t =>
    env.DB.prepare(
      "INSERT OR REPLACE INTO teams(season_id,team_id,name,short_name) VALUES(?,?,?,?)"
    ).bind(
      season,
      t.id,
      t.name,
      t.short_name
    )
  );


  const players = (boot.elements || []).map(p =>
    env.DB.prepare(
      `INSERT OR REPLACE INTO players(
        season_id,player_id,web_name,team_id,position,
        now_cost,total_points,minutes,form,points_per_game,
        selected_by_percent,expected_goals,expected_assists,
        creativity,threat,influence,status,updated_at
      ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`
    ).bind(
      season,
      p.id,
      p.web_name,
      p.team,
      p.element_type,
      p.now_cost,
      p.total_points,
      p.minutes,
      p.form,
      p.points_per_game,
      p.selected_by_percent,
      p.expected_goals,
      p.expected_assists,
      p.creativity,
      p.threat,
      p.influence,
      p.status
    )
  );


  const fx = (fixtures || []).map(f =>
    env.DB.prepare(
      `INSERT OR REPLACE INTO fixtures(
        season_id,fixture_id,gameweek,team_h,team_a,
        team_h_difficulty,team_a_difficulty,
        kickoff_time,finished
      ) VALUES(?,?,?,?,?,?,?,?,?)`
    ).bind(
      season,
      f.id,
      f.event,
      f.team_h,
      f.team_a,
      f.team_h_difficulty,
      f.team_a_difficulty,
      f.kickoff_time,
      f.finished ? 1 : 0
    )
  );


  await batchChunks(
    env.DB,
    [...teams, ...players, ...fx],
    50
  );


  const latest = (boot.events || [])
    .filter(e => e.finished)
    .at(-1);


  if (latest) {

    const live = await fetch(
      FPL + `event/${latest.id}/live/`
    ).then(r => r.json());


    const stmts = (live.elements || []).map(e => {

      const s = e.stats || {};

      return env.DB.prepare(
        `INSERT OR REPLACE INTO gameweek_player_stats(
          season_id,gameweek,player_id,minutes,
          total_points,goals_scored,assists,
          clean_sheets,goals_conceded,bonus,bps,
          saves,expected_goals,expected_assists,
          expected_goal_involvements,
          expected_goals_conceded
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(
        season,
        latest.id,
        e.id,
        s.minutes || 0,
        s.total_points || 0,
        s.goals_scored || 0,
        s.assists || 0,
        s.clean_sheets || 0,
        s.goals_conceded || 0,
        s.bonus || 0,
        s.bps || 0,
        s.saves || 0,
        s.expected_goals || null,
        s.expected_assists || null,
        s.expected_goal_involvements || null,
        s.expected_goals_conceded || null
      );
    });


    await batchChunks(env.DB, stmts, 50);
  }


  await env.DB.prepare(
    `INSERT INTO sync_runs(
      source,season_id,gameweek,status,rows_written
    ) VALUES(?,?,?,?,?)`
  ).bind(
    "FPL API",
    season,
    latest?.id || null,
    "success",
    (boot.elements || []).length +
    (fixtures || []).length
  ).run();

}


async function batchChunks(db, stmts, size) {

  for (let i = 0; i < stmts.length; i += size) {
    await db.batch(stmts.slice(i, i + size));
  }

}


function seasonLabel() {

  const d = new Date();
  const y = d.getUTCFullYear();

  return d.getUTCMonth() >= 6
    ? `${y}-${String(y + 1).slice(-2)}`
    : `${y - 1}-${String(y).slice(-2)}`;

}

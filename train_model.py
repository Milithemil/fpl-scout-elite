"""
FPL Scout Elite: leakage-aware historical training and factor diagnostics.

Usage:
  pip install -r requirements-ml.txt
  python train_model.py

Downloads completed seasons 2016-17 through 2025-26 from Vaastav's public FPL archive.
Uses 2016-17..2024-25 for training and holds out the entire 2025-26 season.
The model is only marked accepted if it beats a simple rolling/season-average baseline.
"""
from __future__ import annotations
import json, math, urllib.request
from pathlib import Path
import numpy as np
import pandas as pd

ROOT=Path(__file__).resolve().parent
DATA=ROOT/"historical_data"
DATA.mkdir(exist_ok=True)
SEASONS=[f"{y}-{str(y+1)[-2:]}" for y in range(2016,2026)]
TRAIN_SEASONS=SEASONS[:-1]
TEST_SEASON=SEASONS[-1]
FEATURES=[
 "avg_points_per_gw","avg_minutes_per_gw","avg_bonus_per_gw","avg_xg_per_gw",
 "avg_xa_per_gw","avg_creativity_per_gw","avg_threat_per_gw","avg_influence_per_gw",
 "current_price","next_home"
]
STAT_COLS={
 "points":"total_points","minutes":"minutes","bonus":"bonus",
 "xg":"expected_goals","xa":"expected_assists","creativity":"creativity",
 "threat":"threat","influence":"influence"
}
def download_season(season:str)->pd.DataFrame:
    path=DATA/f"{season}_merged_gw.csv"
    if not path.exists():
        url=f"https://raw.githubusercontent.com/vaastav/Fantasy-Premier-League/master/data/{season}/gws/merged_gw.csv"
        req=urllib.request.Request(url,headers={"User-Agent":"FPL-Scout-Elite-Training/1.0"})
        with urllib.request.urlopen(req,timeout=90) as response:
            path.write_bytes(response.read())
    enc="latin-1" if season in ("2016-17","2017-18","2018-19") else "utf-8"
    df=pd.read_csv(path,encoding=enc,low_memory=False)
    if "element" not in df.columns or "total_points" not in df.columns:
        raise ValueError(f"{season}: required columns missing")
    if "GW" not in df.columns:
        if "round" not in df.columns: raise ValueError(f"{season}: no GW/round column")
        df["GW"]=df["round"]
    df["season"]=season
    return df
def make_samples(df:pd.DataFrame)->pd.DataFrame:
    for c in ["element","GW",*STAT_COLS.values(),"value","was_home"]:
        if c not in df.columns: df[c]=0
    for c in ["element","GW",*STAT_COLS.values(),"value"]:
        df[c]=pd.to_numeric(df[c],errors="coerce").fillna(0)
    df["was_home_num"]=df["was_home"].astype(str).str.lower().map({"true":1,"1":1,"false":0,"0":0}).fillna(0)
    agg={c:"sum" for c in STAT_COLS.values()}
    agg.update({"value":"last","was_home_num":"mean"})
    gw=df.groupby(["season","element","GW"],as_index=False,sort=True).agg(agg)
    rows=[]
    for (season,element),g in gw.groupby(["season","element"],sort=False):
        g=g.sort_values("GW").reset_index(drop=True)
        sums={c:0.0 for c in STAT_COLS}
        for i in range(len(g)-1):
            cur=g.iloc[i]
            nxt=g[g["GW"]==cur["GW"]+1]
            if nxt.empty:
                for k,c in STAT_COLS.items(): sums[k]+=float(cur[c])
                continue
            for k,c in STAT_COLS.items(): sums[k]+=float(cur[c])
            count=i+1
            row={
                "season":season,
                "avg_points_per_gw":sums["points"]/count,
                "avg_minutes_per_gw":sums["minutes"]/count,
                "avg_bonus_per_gw":sums["bonus"]/count,
                "avg_xg_per_gw":sums["xg"]/count,
                "avg_xa_per_gw":sums["xa"]/count,
                "avg_creativity_per_gw":sums["creativity"]/count,
                "avg_threat_per_gw":sums["threat"]/count,
                "avg_influence_per_gw":sums["influence"]/count,
                "current_price":float(cur["value"])/10.0,
                "next_home":float(nxt.iloc[0]["was_home_num"]),
                "target":float(nxt.iloc[0]["total_points"])
            }
            rows.append(row)
    return pd.DataFrame(rows)
def ridge_fit(X,y,alpha=25.0):
    mean=X.mean(axis=0); scale=X.std(axis=0); scale[scale==0]=1
    Z=(X-mean)/scale; ymean=float(y.mean())
    coef=np.linalg.solve(Z.T@Z+alpha*np.eye(Z.shape[1]),Z.T@(y-ymean))
    intercept=float(ymean-mean.dot(coef/scale))
    return mean,scale,coef/scale,intercept
def predict(X,coef,intercept):
    return np.maximum(0.0,intercept+X@coef)
def mae(y,p): return float(np.mean(np.abs(y-p)))
def main():
    frames=[]
    for season in SEASONS:
        print("Downloading/reading",season,flush=True)
        raw=download_season(season)
        part=make_samples(raw)
        print(season,"rows:",len(part),flush=True)
        frames.append(part)
    all_data=pd.concat(frames,ignore_index=True)
    train=all_data[all_data.season.isin(TRAIN_SEASONS)].copy()
    test=all_data[all_data.season.eq(TEST_SEASON)].copy()
    X=train[FEATURES].to_numpy(float); y=train.target.to_numpy(float)
    Xt=test[FEATURES].to_numpy(float); yt=test.target.to_numpy(float)
    mean,scale,coef,intercept=ridge_fit(X,y,alpha=25.0)
    pred=predict(Xt,coef,intercept)
    baseline=np.maximum(0.0,Xt[:,0])
    model_mae=mae(yt,pred); baseline_mae=mae(yt,baseline)
    rmse=float(np.sqrt(np.mean((yt-pred)**2)))
    rng=np.random.default_rng(42); importance=[]
    for j,name in enumerate(FEATURES):
        shuffled=Xt[:,j].copy();rng.shuffle(shuffled)
        changed=Xt.copy();changed[:,j]=shuffled
        importance.append({
            "feature":name,
            "permutation_mae_increase":round(mae(yt,predict(changed,coef,intercept))-model_mae,4),
            "coefficient":round(float(coef[j]),6)
        })
    importance.sort(key=lambda x:x["permutation_mae_increase"],reverse=True)
    accepted=model_mae<baseline_mae
    artifact={
      "model_version":"fpl-ridge-cumulative-v1","trained_at":pd.Timestamp.utcnow().isoformat(),
      "target":"next_gameweek_total_points","features":FEATURES,
      "means":mean.tolist(),"scales":scale.tolist(),"coefficients":coef.tolist(),
      "intercept":intercept,"alpha":25.0,"train_rows":len(train),"test_rows":len(test),
      "train_seasons":TRAIN_SEASONS,"test_season":TEST_SEASON,
      "mae":round(model_mae,4),"rmse":round(rmse,4),"baseline_mae":round(baseline_mae,4),
      "accepted":accepted,"feature_importance":importance,
      "notes":[
        "Source: Vaastav Fantasy Premier League historical merged_gw.csv.",
        "Features use cumulative season-to-date data through the previous gameweek; target is the next gameweek total points.",
        "Missing expected-goals and expected-assists fields in older seasons are treated as zero.",
        "Entire 2025-26 season is held out from training; no random row split.",
        "This candidate is not production-approved unless its holdout MAE beats the baseline."
      ]
    }
    (ROOT/"model.json").write_text(json.dumps(artifact,ensure_ascii=False,indent=2),encoding="utf-8")
    (ROOT/"model-training-report.json").write_text(json.dumps({
      "summary":"Ridge candidate vs season-to-date points-per-game baseline",
      "train_rows":len(train),"test_rows":len(test),"train_seasons":TRAIN_SEASONS,
      "test_season":TEST_SEASON,"mae":model_mae,"rmse":rmse,
      "baseline_mae":baseline_mae,"accepted":accepted,"feature_importance":importance
    },ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps({"MAE":model_mae,"RMSE":rmse,"baseline_MAE":baseline_mae,"accepted":accepted,"importance":importance},indent=2))
if __name__=="__main__": main()

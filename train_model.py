"""
Train a leakage-aware ridge regression model for next-GW FPL points.
Input: Vaastav merged_gw.csv files concatenated with a 'season' column.
Install: pip install pandas numpy
Run: python train_model.py path/to/all_seasons.csv
Output: ../public/model.json
"""
import sys, json
import numpy as np
import pandas as pd
from pathlib import Path

FEATURES=["lag_points_3","lag_minutes_3","lag_xg_3","lag_xa_3","lag_bonus_3"]
ALIASES={
 "player":["element","player_id"], "gw":["round","GW","gameweek"],
 "points":["total_points"], "minutes":["minutes"], "xg":["expected_goals"],
 "xa":["expected_assists"], "bonus":["bonus"]
}
def col(df,key):
 for c in ALIASES[key]:
  if c in df.columns:return c
 raise ValueError(f"Missing column for {key}: tried {ALIASES[key]}")
def main():
 if len(sys.argv)<2: raise SystemExit("Usage: python train_model.py merged_all_seasons.csv")
 df=pd.read_csv(sys.argv[1],low_memory=False)
 if "season" not in df: raise ValueError("CSV needs a season column")
 names={k:col(df,k) for k in ALIASES}
 df=df.copy()
 for k in ["gw","points","minutes","xg","xa","bonus"]:
  df[names[k]]=pd.to_numeric(df[names[k]],errors="coerce")
 df[names["player"]]=pd.to_numeric(df[names["player"]],errors="coerce")
 df=df.dropna(subset=[names["player"],names["gw"],names["points"]])
 df=df.sort_values(["season",names["player"],names["gw"]])
 groups=df.groupby(["season",names["player"]],sort=False)
 mapping={"points":"lag_points_3","minutes":"lag_minutes_3","xg":"lag_xg_3","xa":"lag_xa_3","bonus":"lag_bonus_3"}
 for source,feature in mapping.items():
  df[feature]=groups[names[source]].transform(lambda s:s.shift(1).rolling(3,min_periods=1).mean())
 df["target_next_gw"]=groups[names["points"]].shift(-1)
 df=df.dropna(subset=FEATURES+["target_next_gw"])
 # Chronological split by row order after sorting; never random split.
 df=df.sort_values(["season",names["gw"]]).reset_index(drop=True)
 cut=max(int(len(df)*0.8),1)
 train,test=df.iloc[:cut],df.iloc[cut:]
 if len(test)<100: raise ValueError("Not enough held-out rows for a useful temporal test")
 X=train[FEATURES].to_numpy(float); y=train.target_next_gw.to_numpy(float)
 mu=X.mean(0); sd=X.std(0); sd[sd==0]=1
 Z=(X-mu)/sd
 alpha=8.0
 A=Z.T@Z+alpha*np.eye(Z.shape[1])
 coef=np.linalg.solve(A,Z.T@(y-y.mean()))
 intercept=float(y.mean()-mu.dot(coef/sd))
 def predict(frame):
  return intercept+frame[FEATURES].to_numpy(float)@(coef/sd)
 pred=np.maximum(0,predict(test))
 baseline=np.maximum(0,test.lag_points_3.to_numpy(float))
 actual=test.target_next_gw.to_numpy(float)
 mae=float(np.mean(np.abs(actual-pred)))
 rmse=float(np.sqrt(np.mean((actual-pred)**2)))
 base_mae=float(np.mean(np.abs(actual-baseline)))
 accepted=mae<base_mae
 artifact={"version":"ridge-next-gw-v1","features":FEATURES,"means":mu.tolist(),"scales":sd.tolist(),"coefficients":(coef/sd).tolist(),"intercept":intercept,"mae":mae,"rmse":rmse,"baseline_mae":base_mae,"train_rows":len(train),"test_rows":len(test),"accepted":accepted,"cutoff_season":str(test.iloc[0]["season"]),"note":"Only accepted if chronological holdout MAE beats 3-GW rolling-mean baseline."}
 out=Path(__file__).resolve().parents[1]/"public"/"model.json"
 out.write_text(json.dumps(artifact,indent=2))
 print(json.dumps(artifact,indent=2))
 print("Saved:",out)
if __name__=="__main__":main()

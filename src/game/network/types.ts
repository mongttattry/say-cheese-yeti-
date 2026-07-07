export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: string;
  stunned: boolean;
  online: boolean;
  account: string;
  updated: boolean;
  score?: number;
  firstScoredAt?: number;
}

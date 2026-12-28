export const ASSETS = ['BTC', 'ETH', 'SOL', 'BNB', 'DOGE'] as const;
export type Mode = 'fake' | 'paper' | 'demo' | 'live';
export type Style = 'daily' | 'selective';
export interface Risk { budget: string; orderEUR: string; maxAssetBps: number; maxTotalBps: number; maxLossEUR: string; stopBps: number; takeProfitBps: number; maxHoldHours: number; maxBuysPerDay: number; maxSpreadBps: number }
export interface DecisionProfile { version:string; weights:Record<string,number>; buyThreshold:number; sellThreshold:number }
export interface Config { mode: Mode; style: Style; quote: 'EUR'; initialCash: string; host: string; risk: Risk | null; feeBps: number; slippageBps: number; slots: string[]; decisionProfile?:DecisionProfile; dailyMultiFrame?:boolean; executionPolicy?:'assisted'|'automatic' }
export interface Candle { ts: number; open?:string; close: string; high: string; low: string; volume: string }
export interface Market { instId: string; asset: string; bid: string; ask: string; ts: number; step: string; tick?: string; min: string; candles: Candle[]; barMs: number; exitCandles?:Candle[]; exitBarMs?:number; entryFrames?:{context:Candle[];timing:Candle[]} }
export interface Position { instId: string; qty: string; cost: string; opened: number; style: Style; stopBps: number; takeProfitBps: number; maxHoldHours: number; decisionProfile?:DecisionProfile }
export interface Portfolio { cash: string; initial: string; positions: Record<string, Position>; fees: string; realized: string }
export interface Proposal { instId: string; side: 'buy' | 'sell'; qty: string; reason: string; signal: string }
export interface Result { runId: string; mode: Mode; style: Style; at: string; messages: string[]; orders: unknown[]; portfolio: Portfolio; equity: string; status: string }

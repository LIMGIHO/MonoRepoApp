import { GamePhase } from '../domain/gameTypes';

export type GameBackAction = 'consume';

export const resolveGameBackAction = (_phase: GamePhase): GameBackAction => 'consume';

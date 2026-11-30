import {gameJourney} from '../journey.js';
import {skyFlight} from './state.js';

export function skyJourney(plan,listeners){return gameJourney('sky',skyFlight,plan,listeners);}

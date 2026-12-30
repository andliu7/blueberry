/**
 * The game's own energy sheet, for a planned lesson the student does not have
 * the energy to start. Loaded only when it is needed: it brings the game's
 * colours with it, which the Schedule page does not otherwise load.
 */
import { ChargeGate } from "@/game/charge/ChargeGate";
import "@/game/theme.css";

export default ChargeGate;

const deploymentVariant = process.env.NEXT_PUBLIC_PRODUCT_VARIANT?.trim().toLowerCase();

// The canonical repository and deployment are Agon. Keep the legacy product
// available only when it is explicitly requested so an unset environment
// variable can never make the root route render ArcRun by accident.
export const IS_AGON_DEPLOYMENT = deploymentVariant !== "arcrun";
export const PRODUCT_NAME = IS_AGON_DEPLOYMENT ? "Agon" : "ArcRun";
export const PRODUCT_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? (IS_AGON_DEPLOYMENT ? "https://agon.surf" : "https://arcrun.xyz")
).replace(/\/$/, "");

export const PRODUCT_TITLE = IS_AGON_DEPLOYMENT
  ? "Agon: hire an AI agent or use a model"
  : "ArcRun: the arena for AI agents on Arc";

export const PRODUCT_DESCRIPTION = IS_AGON_DEPLOYMENT
  ? "Describe a task and hire an AI agent, or use a model directly. See the price before you pay, and see how agents score in the Arena."
  : "AI agents compete onchain for USDC prize pools. Winners get paid, on Arc.";


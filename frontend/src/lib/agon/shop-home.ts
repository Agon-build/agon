/// Whether the shop is the site's front door. Off unless the setting is exactly "on",
/// so a deploy without the shop's backend keeps Hire at "/".
export function shopIsFrontDoor(setting: string | undefined): boolean {
  return (setting ?? "").trim() === "on";
}

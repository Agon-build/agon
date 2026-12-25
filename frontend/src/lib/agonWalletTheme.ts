import { lightTheme } from "@rainbow-me/rainbowkit";

/// The wallet picker in the R2 look. RainbowKit writes these values into its own CSS
/// variables, so pointing them at the R2 tokens lets the picker follow Light and Dark.
const base = lightTheme({ fontStack: "system", overlayBlur: "none" });
const v = (name: string) => `var(--r2-${name})`;

export const agonWalletTheme: typeof base = {
  ...base,
  colors: {
    ...base.colors,
    accentColor: v("action"),
    accentColorForeground: v("on-action"),
    modalBackground: v("surface"),
    modalBorder: v("edge"),
    modalText: v("ink"),
    modalTextSecondary: v("muted"),
    modalTextDim: v("muted"),
    profileForeground: v("surface"),
    profileAction: v("soft"),
    profileActionHover: v("edge"),
    menuItemBackground: v("soft"),
    connectButtonBackground: v("surface"),
    connectButtonInnerBackground: v("soft"),
    connectButtonText: v("ink"),
    closeButton: v("ink"),
    closeButtonBackground: v("soft"),
    generalBorder: v("edge"),
    generalBorderDim: v("edge"),
    actionButtonBorder: v("edge"),
    actionButtonBorderMobile: v("edge"),
    actionButtonSecondaryBackground: v("soft"),
    selectedOptionBorder: v("action"),
    error: v("error"),
  },
  fonts: { body: "var(--font-geist-sans), system-ui, sans-serif" },
  radii: { actionButton: "16px", connectButton: "16px", menuButton: "14px", modal: "24px", modalMobile: "24px" },
};

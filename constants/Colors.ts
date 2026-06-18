// Primary and Secondary Colors
export const primary = "#07a5d7";
export const secondary = "#5ec8e8";

const tintColorLight = primary;
const tintColorDark = "#fff";

export default {
  light: {
    text: "#000",
    background: "#fff",
    tint: tintColorLight,
    tabIconDefault: "#ccc",
    tabIconSelected: tintColorLight,
    primary: primary,
    secondary: secondary,
  },
  dark: {
    text: "#fff",
    background: "#000",
    tint: tintColorDark,
    tabIconDefault: "#ccc",
    tabIconSelected: tintColorDark,
    primary: primary,
    secondary: secondary,
  },
};

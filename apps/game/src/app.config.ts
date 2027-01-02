export default defineAppConfig({
  pages: [
    "pages/index/index",
    "pages/campaign/index",
    "pages/setup/index",
    "pages/custom/index",
    "pages/career/index",
    "pages/achievements/index",
    "pages/play/index",
    "pages/result/index",
    "pages/lifecard/index",
    "pages/collection/index",
    "pages/share/index",
  ],
  window: {
    backgroundTextStyle: "dark",
    navigationBarBackgroundColor: "#f3ecdc",
    navigationBarTitleText: "人生模拟器",
    navigationBarTextStyle: "black",
    backgroundColor: "#f3ecdc",
    navigationStyle: process.env.TARO_ENV === "h5" ? "custom" : "default",
  },
});

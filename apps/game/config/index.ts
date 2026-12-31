import path from "node:path";
import { defineConfig } from "@tarojs/cli";
import { transitionsStaticPlugin } from "./transitions-plugin";

export default defineConfig(async (merge) => {
  const isWeapp = process.env.TARO_ENV === "weapp";
  const baseConfig = {
    projectName: "lifegame",
    date: "2026-12-30",
    designWidth: 750,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      375: 2,
      828: 1.81 / 2,
    },
    sourceRoot: "src",
    outputRoot: isWeapp ? "dist-weapp" : "dist",
    plugins: ["@tarojs/plugin-framework-react"],
    defineConstants: {},
    copy: {
      patterns: [],
      options: {},
    },
    framework: "react",
    compiler: "vite",
    cache: {
      enable: false,
    },
    alias: {
      "@": path.resolve(__dirname, "../src"),
    },
    mini: {
      postcss: {
        pxtransform: { enable: true, config: {} },
        cssModules: { enable: false },
      },
    },
    h5: {
      publicDir: path.resolve(__dirname, "../public"),
      compiler: {
        type: "vite",
        vitePlugins: [
          transitionsStaticPlugin(
            path.resolve(__dirname, "../public/transitions"),
            path.resolve(__dirname, "../dist"),
          ),
        ],
      },
      publicPath: "./",
      staticDirectory: "static",
      router: { mode: "hash" },
      devServer: {
        port: 10086,
        host: "127.0.0.1",
      },
      postcss: {
        pxtransform: { enable: false, config: {} },
        autoprefixer: { enable: true, config: {} },
        cssModules: { enable: false },
      },
    },
  };
  return merge({}, baseConfig);
});

// Web sitesiyle ortak saf dosyalar (../src/lib: tarih, saat ızgarası, metinler) doğrudan kullanılır.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const ortak = path.resolve(__dirname, "../src/lib");
config.watchFolders = [...(config.watchFolders ?? []), ortak];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];
module.exports = config;

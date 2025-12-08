const { getDefaultConfig } = require('@expo/metro-config');
const path = require('path');

// Disable bundle splitting to avoid missing chunk/module lookups in release bundles.
process.env.EXPO_NO_BUNDLE_SPLITTING = '1';

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
// Allow Metro to look up modules (like App.tsx) beyond package scope
config.resolver.disableHierarchicalLookup = false;
config.resolver.assetExts = [...config.resolver.assetExts, 'csv'];

module.exports = config;

import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import packageJson from './package.json';
import { routes } from './src/routes';

const nextConfig: NextConfig = {
  output: 'standalone',
  env: {
    APP_VERSION: packageJson.version,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cards.scryfall.io',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'svgs.scryfall.io',
        pathname: '/**',
      },
    ],
  },
};

const isDev = process.env.NODE_ENV === 'development';
const isDockerBuild = process.env.DOCKER_BUILD === '1';

const sentryBuildOptions = {
  org: 'kalopsiadev',
  project: 'bindrr',
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: routes.monitoring,
  treeshake: { removeDebugLogging: true },
} as const;

export default isDev || isDockerBuild
  ? nextConfig
  : withSentryConfig(nextConfig, sentryBuildOptions);

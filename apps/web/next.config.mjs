/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',

  experimental: {
    serverActions: {
      allowedOrigins: [
        'localhost:3000',
        'congenial-guide-696rjj44j455crvw7-3000.app.github.dev'
      ]
    }
  }
};

export default nextConfig;

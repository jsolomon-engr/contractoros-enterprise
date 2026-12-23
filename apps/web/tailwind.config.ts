import type { Config } from 'tailwindcss';
import path from 'node:path';

const config: Config = {
  content: {
    relative: true,
    files: [
      './app/**/*.{js,ts,jsx,tsx,mdx}',
      './components/**/*.{js,ts,jsx,tsx,mdx}',
      './lib/**/*.{js,ts,jsx,tsx,mdx}'
    ]
  },

  theme: {
    extend: {
      colors: {
        navy: {
          950: '#0b1427',
          900: '#101e36',
          800: '#193051'
        },
        brand: {
          500: '#3977ee',
          600: '#225ed5'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'sans-serif']
      }
    }
  },

  plugins: []
};

export default config;

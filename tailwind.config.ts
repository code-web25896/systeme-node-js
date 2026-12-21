import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        champagne: '#b6975f', ivory: '#fbfaf8', taupe: '#918b81', charcoal: '#302d28',
      },
      fontFamily: { sans: ['DM Sans', 'Inter', 'sans-serif'], display: ['Playfair Display', 'serif'] },
    },
  },
  plugins: [],
};

export default config;

import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F7F9FC",
        ink: "#14213D",
        quiet: "#4A5875",
        line: "#CBD4E3",
        action: "#1F4FBF",
        mistake: "#FFE75C", // The class's faulty rule, and nothing else.
        pass: "#17693B",
        fail: "#B3261E",
      },
      fontFamily: { sans: ['"Atkinson Hyperlegible"', "system-ui", "sans-serif"] },
      fontSize: {
        note: ["15px", "22px"],
        body: ["17px", "26px"],
        section: ["20px", "28px"],
        heading: ["30px", "36px"],
        example: ["44px", "50px"],
      },
      borderRadius: { DEFAULT: "3px" },
    },
  },
  plugins: [],
};

export default config;

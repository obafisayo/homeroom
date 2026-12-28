import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F9FBFB", // The whiteboard.
        wall: "#DCE6E3", // The painted classroom wall behind it.
        ink: "#14213D",
        quiet: "#4A5875",
        line: "#CBD4E3",
        action: "#1F4FBF",
        metal: "#D3D8DF", // The frame and the tray.
        mistake: "#FFE75C", // The class's faulty rule, and nothing else.
        pass: "#17693B",
        fail: "#B3261E",
      },
      fontFamily: {
        sans: ['"Atkinson Hyperlegible"', "system-ui", "sans-serif"],
        // Marker writing: headings on the board and the teacher's own words. Fonts every system already has.
        hand: ['"Marker Felt"', '"Segoe Print"', '"Ink Free"', '"Comic Sans MS"', "casual", "cursive"],
      },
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

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#081510",
        mist: "#eef7f3",
        brand: "#0a8f69",
        pine: "#06543d",
        sand: "#f5ede0",
        alert: "#ffd166"
      },
      fontFamily: {
        display: ["Syne", "sans-serif"],
        body: ["Manrope", "sans-serif"]
      },
      boxShadow: {
        soft: "0 24px 60px rgba(16, 44, 34, 0.12)"
      },
      backgroundImage: {
        "hero-glow": "linear-gradient(135deg, rgba(10,143,105,0.12), rgba(255,209,102,0.18))"
      }
    }
  },
  plugins: []
};

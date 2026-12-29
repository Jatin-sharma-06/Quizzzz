import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Quizzzz — Live Quizzes & Polls",
    short_name: "Quizzzz",
    description: "Join live quizzes, host real-time competitions, and run voting polls from your phone.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f1f3f7",
    theme_color: "#3e30d9",
    icons: [
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    shortcuts: [
      {
        name: "Join a Quiz",
        short_name: "Join",
        url: "/join",
      },
      {
        name: "Forms & Polls",
        short_name: "Polls",
        url: "/forms",
      },
    ],
  };
}

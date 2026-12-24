export const PLAYER_PHOTO_MAP: Readonly<Record<string, string>> = {
  "R. Sharma": "/players/r-sharma.webp",
  "Y. Jaiswal": "/players/y-jaiswal.webp",
  "V. Kohli": "/players/v-kohli.webp",
  "S. Yadav": "/players/s-yadav.webp",
  "R. Pant": "/players/r-pant.webp",
  "H. Pandya": "/players/h-pandya.webp",
  "R. Jadeja": "/players/r-jadeja.webp",
  "A. Patel": "/players/a-patel.webp",
  "K. Yadav": "/players/k-yadav.webp",
  "J. Bumrah": "/players/j-bumrah.webp",
  "M. Siraj": "/players/m-siraj.webp",
  "T. Head": "/players/t-head.webp",
  "M. Marsh": "/players/m-marsh.webp",
  "S. Smith": "/players/s-smith.webp",
  "G. Maxwell": "/players/g-maxwell.webp",
  "J. Inglis": "/players/j-inglis.webp",
  "M. Stoinis": "/players/m-stoinis.webp",
  "P. Cummins": "/players/p-cummins.webp",
  "M. Starc": "/players/m-starc.webp",
  "A. Zampa": "/players/a-zampa.webp",
  "J. Hazlewood": "/players/j-hazlewood.webp",
};

export function getPlayerPhotoUrl(name: string): string | null {
  return PLAYER_PHOTO_MAP[name] ?? null;
}

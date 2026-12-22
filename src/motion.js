// How the 3D picture's moves are paced: plain numbers, so it is tested on its own.

// The longest one frame may count for, in seconds. The bag opening and the view turning are measured in time, so a
// slow frame counts for its real length and they keep their pace, down to four frames a second. One long pause (the
// page hidden, a bag rebuilt) counts for no more than this, and so cannot carry a move to its end.
export const FRAME_MOST = 0.25;
export const frameTime = (now, then) => Math.min(FRAME_MOST, Math.max(0, (now - then) / 1000));

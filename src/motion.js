// How the 3D picture's moves are paced: plain numbers, so it is tested on its own.

// The longest one frame may count for, in seconds. The bag opening and the view turning are measured in time, so a
// slow frame counts for its real length and they keep their pace, down to four frames a second. One long pause (the
// page hidden, a bag rebuilt) counts for no more than this, and so cannot carry a move to its end.
export const FRAME_MOST = 0.25;
export const frameTime = (now, then) => Math.min(FRAME_MOST, Math.max(0, (now - then) / 1000));

// A turn of the bag by hand eases to rest: every frame takes up a share of what is left of it. The controls take the
// same share, a twentieth, at every frame, which suits sixty frames a second. Slower, the turn would trail the hand
// and drift on for as many frames: at five frames a second, forty seconds. So a longer frame takes the share that as
// many sixtieths of a second would have taken, and the easing lasts as long whatever the pace. A shorter frame (a
// faster screen) keeps the twentieth.
export const EASE = 0.05;
export const easeShare = (dt) => (dt * 60 <= 1 ? EASE : 1 - Math.pow(1 - EASE, dt * 60));

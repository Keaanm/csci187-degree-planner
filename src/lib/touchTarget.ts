// On a touch screen, small icon buttons (a course's status and remove buttons, a credit's
// remove button) and short text links (the header's, "Change results") get an invisible
// target 20px taller and wider, so they're easy to tap without making them bigger on a
// laptop. Two of them side by side need a 20px gap there, or their targets overlap.
export const TOUCH_TARGET = "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 pointer-coarse:after:content-['']";

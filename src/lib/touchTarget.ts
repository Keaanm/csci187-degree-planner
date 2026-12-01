// On a touch screen, small icon buttons (a course's status and remove buttons, a credit's
// remove button) get an invisible 40px target around them, so they're easy to tap without
// making them bigger on a laptop.
export const TOUCH_TARGET = "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 pointer-coarse:after:content-['']";

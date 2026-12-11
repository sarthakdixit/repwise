import { createContext } from 'react';

/**
 * False while the splash screen still covers the app. Entrance animations wait for it
 * to turn true so they play when the user can actually see them.
 */
export const RevealContext = createContext(true);

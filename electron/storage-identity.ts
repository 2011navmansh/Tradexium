import { app } from 'electron';
import path from 'node:path';

// Everything the app saves is filed under this name: the profile folder, and the key that
// safeStorage encrypts with.
// This module must be the first import of main.ts: it has to run before anything asks for userData.
export const storageName = 'Tradexium';

app.setName(storageName);
app.setPath('userData', path.join(app.getPath('appData'), storageName));

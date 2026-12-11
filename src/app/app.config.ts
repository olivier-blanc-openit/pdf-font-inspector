import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideTaiga, tuiHintOptionsProvider } from '@taiga-ui/core';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideTaiga({ scrollbars: 'native' }),
    // Tooltips carry the help: show them almost at once (Taiga waits 500 ms by default).
    tuiHintOptionsProvider({ showDelay: 100, hideDelay: 100 }),
  ],
};

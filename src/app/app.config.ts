import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideTaiga } from '@taiga-ui/core';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideTaiga({ scrollbars: 'native' })],
};

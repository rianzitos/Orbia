import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { SetupNeeded } from './app/features/static/setup-needed';
import { environment } from './environments/environment';

const isConfigured = Boolean(environment.supabaseUrl && environment.supabaseKey);

// Sem as chaves do Supabase nada funciona. Uma tela que diz o que fazer ajuda mais
// que uma página em branco com erro no console.
const start = isConfigured
  ? bootstrapApplication(App, appConfig)
  : bootstrapApplication(SetupNeeded);

start.catch((error: unknown) => console.error(error));

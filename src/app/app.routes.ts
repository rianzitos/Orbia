import type { Routes } from '@angular/router';
import { guestOnly, keepDraft, requireAccount } from './core/guards';
import { OrbitLayout } from './layouts/orbit-layout';
import { PlainLayout } from './layouts/plain-layout';

// loadComponent baixa o código de cada página só quando ela é aberta. O editor de tier
// lists e o Markdown, por exemplo, não pesam para quem só está lendo o feed.
export const routes: Routes = [
  {
    path: '',
    component: OrbitLayout,
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/feed/feed-page').then((m) => m.FeedPage),
      },
      {
        path: 'comunidades',
        title: 'Explorar comunidades',
        loadComponent: () =>
          import('./features/communities/explore-page').then((m) => m.ExplorePage),
      },
      {
        path: 'c/:slug',
        loadComponent: () =>
          import('./features/communities/community-page').then((m) => m.CommunityPage),
      },
      {
        path: 'p/:id',
        loadComponent: () => import('./features/posts/post-page').then((m) => m.PostPage),
      },
      {
        path: 'busca',
        title: 'Busca',
        loadComponent: () => import('./features/search/search-page').then((m) => m.SearchPage),
      },
      {
        path: 'u/:username',
        loadComponent: () => import('./features/profile/profile-page').then((m) => m.ProfilePage),
      },
    ],
  },
  {
    path: '',
    component: PlainLayout,
    children: [
      {
        path: 'entrar',
        title: 'Entrar',
        canActivate: [guestOnly],
        loadComponent: () => import('./features/auth/sign-in-page').then((m) => m.SignInPage),
      },
      {
        path: 'cadastro',
        title: 'Criar conta',
        canActivate: [guestOnly],
        loadComponent: () => import('./features/auth/sign-up-page').then((m) => m.SignUpPage),
      },
      {
        path: 'recuperar',
        title: 'Recuperar acesso',
        loadComponent: () => import('./features/auth/recover-page').then((m) => m.RecoverPage),
      },
      {
        path: 'nova-senha',
        title: 'Nova senha',
        loadComponent: () =>
          import('./features/auth/new-password-page').then((m) => m.NewPasswordPage),
      },
      {
        path: 'conta',
        title: 'Editar perfil',
        canActivate: [requireAccount],
        loadComponent: () => import('./features/profile/account-page').then((m) => m.AccountPage),
      },
      {
        path: 'conta/excluir',
        title: 'Excluir a conta',
        canActivate: [requireAccount],
        loadComponent: () =>
          import('./features/profile/delete-account-page').then((m) => m.DeleteAccountPage),
      },
      {
        path: 'notificacoes',
        title: 'Notificações',
        canActivate: [requireAccount],
        loadComponent: () =>
          import('./features/notifications/notifications-page').then((m) => m.NotificationsPage),
      },
      {
        path: 'publicar',
        title: 'Publicar',
        canActivate: [requireAccount],
        canDeactivate: [keepDraft],
        loadComponent: () => import('./features/posts/compose-page').then((m) => m.ComposePage),
      },
      {
        path: 'p/:id/editar',
        title: 'Editar publicação',
        canActivate: [requireAccount],
        canDeactivate: [keepDraft],
        loadComponent: () => import('./features/posts/compose-page').then((m) => m.ComposePage),
      },
      {
        path: 'comunidades/nova',
        title: 'Criar comunidade',
        canActivate: [requireAccount],
        loadComponent: () =>
          import('./features/communities/community-form-page').then((m) => m.CommunityFormPage),
      },
      {
        path: 'c/:slug/editar',
        title: 'Editar comunidade',
        canActivate: [requireAccount],
        loadComponent: () =>
          import('./features/communities/community-form-page').then((m) => m.CommunityFormPage),
      },
      {
        path: 'c/:slug/moderacao',
        title: 'Moderação',
        canActivate: [requireAccount],
        loadComponent: () =>
          import('./features/moderation/moderation-page').then((m) => m.ModerationPage),
      },
      {
        path: 'c/:slug/voz',
        title: 'Sala de voz',
        canActivate: [requireAccount],
        loadComponent: () => import('./features/voice/voice-page').then((m) => m.VoicePage),
      },
      {
        path: 'regras',
        title: 'Regras',
        loadComponent: () => import('./features/rules/rules-page').then((m) => m.RulesPage),
      },
      {
        path: 'privacidade',
        title: 'Privacidade',
        loadComponent: () => import('./features/static/privacy-page').then((m) => m.PrivacyPage),
      },
      {
        path: '**',
        title: 'Página não encontrada',
        loadComponent: () => import('./features/static/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
];

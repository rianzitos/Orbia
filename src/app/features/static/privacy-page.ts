import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-privacy-page',
  imports: [RouterLink],
  template: `
    <article class="page-column prose">
      <h1 class="!text-2xl !font-extrabold">O que guardamos sobre você</h1>
      <p>
        A ORBIA pede só o necessário para funcionar. Não há anúncios nem rastreadores de terceiros.
      </p>

      <h2>O que só você vê</h2>
      <ul>
        <li>Seu e-mail, usado para entrar e recuperar a senha.</li>
        <li>Seus votos. As outras pessoas veem apenas o total, inclusive nas notificações.</li>
        <li>Quando você abriu as notificações pela última vez, para saber quais são novas.</li>
        <li>Qual versão das regras você aceitou ao criar a conta.</li>
        <li>
          A senha, que nem nós vemos: o que fica guardado é um código que não dá para reverter.
        </li>
      </ul>

      <h2>O que todo mundo vê</h2>
      <ul>
        <li>Nome, nome de usuário, foto e o texto sobre você.</li>
        <li>O que você publica e comenta, e as comunidades de que participa.</li>
      </ul>

      <h2>O que a moderação vê</h2>
      <p>
        Quando alguém denuncia um conteúdo, a moderação da comunidade vê o motivo e o conteúdo, não
        quem denunciou. Se remove algo, uma cópia do texto fica no registro para a decisão poder ser
        revista.
      </p>

      <h2>Imagens</h2>
      <p>
        As imagens são refeitas no seu navegador antes do envio. Isso apaga os dados escondidos da
        foto, como o lugar onde ela foi tirada.
      </p>
      <p>
        Quem faz a própria versão da sua tier list leva uma cópia das imagens dela. Se você excluir
        a sua, a versão da outra pessoa continua no ar, sem o link para você.
      </p>
      <p>
        O banner e o ícone que você colocar numa comunidade passam a ser dela. Quem modera depois de
        você pode trocar ou tirar.
      </p>

      <h2>Sala de voz</h2>
      <p>
        A voz vai direto de um aparelho para o outro. Ela não passa pela ORBIA, e não gravamos nada.
      </p>
      <ul>
        <li>
          Para isso funcionar, os aparelhos trocam endereços. Quem está na sala com você pode
          descobrir o seu IP, que mostra a cidade aproximada e o provedor de internet.
        </li>
        <li>
          O banco entrega esses endereços e apaga em seguida. Um servidor da Cloudflare também vê o
          seu IP, porque é ele que conta ao seu navegador qual é.
        </li>
        <li>
          Quem participa da comunidade vê que você está na sala. Quando você sai, isso se apaga.
          Guardamos por pouco tempo a hora em que você entrou, só para limitar abuso.
        </li>
        <li>Se a moderação tira alguém da sala, a decisão fica no registro dela.</li>
      </ul>

      <h2>No seu navegador</h2>
      <p>
        Guardamos a sua sessão, para você não precisar entrar toda vez, e o tema claro ou escuro que
        você escolheu.
      </p>

      <h2>Apagar</h2>
      <p>
        Você pode excluir suas publicações e comentários quando quiser. Para apagar a conta inteira,
        vá em <a class="link" routerLink="/conta/excluir">Excluir a conta</a>. Perfil, foto, e-mail
        e votos somem na hora.
      </p>
      <p>
        O que você escreveu pode ficar no ar sem o seu nome ou ser apagado junto, e quem escolhe é
        você. Mesmo apagando tudo, as respostas das outras pessoas continuam, com um aviso no lugar
        do seu texto.
      </p>
    </article>
  `,
})
export class PrivacyPage {}

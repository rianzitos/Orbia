/**
 * Uma fila só, atendida por `atOnce` ao mesmo tempo: a próxima tarefa começa quando qualquer
 * uma termina. Se uma falha, a fila para, e o erro só sai depois que as que já tinham
 * começado terminam. Assim, quem tentar de novo não encontra a tentativa anterior rodando.
 */
export async function inParallel<T>(
  items: readonly T[],
  atOnce: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const attend = async () => {
    while (next < items.length) {
      const item = items[next++];
      try {
        await task(item);
      } catch (error) {
        next = items.length;
        throw error;
      }
    }
  };
  const results = await Promise.allSettled(Array.from({ length: atOnce }, attend));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    throw failure.reason;
  }
}

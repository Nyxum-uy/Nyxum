// Arma las animaciones de cada sección recién cuando se está por ver.
// Así, al cargar la página casi no hay trabajo de JavaScript (mejor para
// celulares y para Lighthouse), y cada sección se prepara en una tarea corta.
//
// Se observan las secciones enteras (no sus hijos): las de abajo usan
// content-visibility y su contenido todavía no tiene medidas.

const MARGEN = '25% 0px 60% 0px'; // se arma un poco antes de entrar, de arriba o de abajo

/**
 * Devuelve alAcercarse(seccion, iniciar): corre iniciar(seccion) una sola vez,
 * dentro del contexto de gsap.matchMedia (así se deshace junto con todo lo demás).
 */
export function crearObservador(contexto) {
  const tareas = new Map();

  const observador = new IntersectionObserver(
    (entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue;
        observador.unobserve(entrada.target);
        const pendientes = tareas.get(entrada.target) ?? [];
        tareas.delete(entrada.target);
        contexto.add(() => pendientes.forEach((iniciar) => iniciar(entrada.target)));
      }
    },
    { rootMargin: MARGEN },
  );

  const alAcercarse = (seccion, iniciar) => {
    if (!seccion) return;
    if (!tareas.has(seccion)) {
      tareas.set(seccion, []);
      observador.observe(seccion);
    }
    tareas.get(seccion).push(iniciar);
  };
  alAcercarse.dejar = () => observador.disconnect();
  return alAcercarse;
}

/** true si el elemento ya quedó arriba de la pantalla (no tiene sentido "revelarlo"). */
export const yaPaso = (elemento) => elemento.getBoundingClientRect().bottom < 0;

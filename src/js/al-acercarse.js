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
 * Si seccion no existe en esta página, no hace nada.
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
        // Si iniciar devuelve una función, se llama al deshacer (para volver atrás
        // lo que no es de GSAP: clases, variables CSS, textos)
        contexto.add(() => {
          const deshacer = pendientes.map((iniciar) => iniciar(entrada.target)).filter((f) => typeof f === 'function');
          return () => deshacer.forEach((f) => f());
        });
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

/**
 * true si el elemento ya se está viendo. Pasa al cargar una página con algo para
 * revelar ya a la vista (por ejemplo, el costado del formulario de Contacto): eso
 * se deja como está, porque esconderlo para mostrarlo de nuevo sería un parpadeo.
 */
export const yaSeVe = (elemento) => {
  const caja = elemento.getBoundingClientRect();
  return caja.top < window.innerHeight && caja.bottom > 0;
};

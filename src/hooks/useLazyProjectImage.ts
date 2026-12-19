import { useState, useEffect } from 'react';
import { useLazyLoad } from './useIntersectionObserver';
import type { ProjectData } from '../types/api';

interface UseLazyProjectImageOptions {
  /**
   * Décalage en pixels pour commencer le chargement avant que l'élément soit visible
   */
  rootMargin?: string;
  /**
   * Seuil de visibilité (0 = dès qu'un pixel est visible, 1 = entièrement visible)
   */
  threshold?: number;
  /**
   * Si true, force le chargement même sans visibilité (utile pour debug)
   */
  forceLoad?: boolean;
  /**
   * Délai avant de commencer le chargement (en ms)
   */
  delay?: number;
}

interface LazyImageState {
  /**
   * L'image est-elle chargée ?
   */
  isLoaded: boolean;
  /**
   * Y a-t-il une erreur de chargement ?
   */
  hasError: boolean;
  /**
   * Le chargement est-il en cours ?
   */
  isLoading: boolean;
  /**
   * L'élément est-il visible (ou l'a-t-il été) ?
   */
  isVisible: boolean;
  /**
   * URL de l'image (null si pas encore chargée)
   */
  imageUrl: string | null;
  /**
   * URLs des screenshots (vide si pas encore chargées)
   */
  screenshots: string[];
}

/**
 * Hook pour le lazy loading intelligent des images de projets
 * Combine la détection de visibilité avec le chargement d'images
 */
export const useLazyProjectImage = (
  project: ProjectData,
  lang: 'fr' | 'en' = 'fr', // Ajout du paramètre langue
  options: UseLazyProjectImageOptions = {}
): LazyImageState & { ref: React.RefObject<HTMLElement> } => {
  const {
    rootMargin = '100px', // Chargement plus anticipé pour l'UX
    threshold = 0.1,
    forceLoad = false,
    delay = 0,
  } = options;

  // Hook de visibilité
  const { ref, isIntersecting, hasIntersected } = useLazyLoad({
    rootMargin,
    threshold,
    delay,
  });

  // Dernières images reçues (conservées pendant un rechargement, ex. changement de langue)
  const [images, setImages] = useState<{ imageUrl: string | null; screenshots: string[] } | null>(null);
  // Requête (projet + langue) à laquelle correspond la dernière réponse reçue
  const [settled, setSettled] = useState<{ key: string; hasError: boolean } | null>(null);

  // Détermine si on doit charger l'image
  const shouldLoad = forceLoad || hasIntersected || isIntersecting;
  const needsImages = Boolean(project.hasImage || project.hasScreenshots);
  const requestKey = `${project.name}|${lang}`;

  // Chargement d'image personnalisé pour le lazy loading
  useEffect(() => {
    if (!shouldLoad || !needsImages) {
      return;
    }

    let cancelled = false;

    // Import dynamique de la fonction API
    import('../api').then(({ fetchProjectImages }) => {
      return fetchProjectImages(project.name, lang); // Utilisation de la langue
    })
    .then(data => {
      if (cancelled) return;
      setImages({
        imageUrl: data?.image || null,
        screenshots: data?.screenshots || [],
      });
      setSettled({ key: requestKey, hasError: false });
    })
    .catch(error => {
      if (cancelled) return;
      console.error(`Failed to lazy load images for ${project.name}:`, error);
      setSettled({ key: requestKey, hasError: true });
    });

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, needsImages, project.name, lang, requestKey]);

  // États dérivés : rien à synchroniser via un effet
  const isCurrent = settled?.key === requestKey;
  const imageState: LazyImageState = {
    isVisible: isIntersecting || hasIntersected,
    isLoading: shouldLoad && needsImages && !isCurrent,
    hasError: isCurrent && settled.hasError,
    isLoaded: images !== null,
    imageUrl: images?.imageUrl ?? null,
    screenshots: images?.screenshots ?? [],
  };
  const { isVisible, isLoading, isLoaded, hasError } = imageState;

  // Debug en mode développement
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      console.log(`[LazyLoad] ${project.name}:`, {
        shouldLoad,
        isVisible,
        isLoading,
        isLoaded,
        hasError,
      });
    }
  }, [project.name, shouldLoad, isVisible, isLoading, isLoaded, hasError]);

  return {
    ref: ref as React.RefObject<HTMLElement>,
    ...imageState,
  };
};

/**
 * Hook spécialisé pour le lazy loading des screenshots
 * Utilisé dans ProjectDetails quand on ne veut charger que les screenshots
 */
export const useLazyScreenshots = (
  project: ProjectData,
  lang: 'fr' | 'en' = 'fr', // Ajout du paramètre langue
  options: UseLazyProjectImageOptions = {}
) => {
  const result = useLazyProjectImage(project, lang, { // Correction: passage de la langue
    ...options,
    // Pour les screenshots, on peut être moins anticipé
    rootMargin: options.rootMargin || '50px',
  });

  return {
    ref: result.ref,
    screenshots: result.screenshots,
    isLoading: result.isLoading && project.hasScreenshots,
    hasError: result.hasError,
    isVisible: result.isVisible,
    // Indique si on doit afficher le composant screenshots
    shouldShowScreenshots: result.isVisible && project.hasScreenshots,
  };
};

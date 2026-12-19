import { useState, useEffect } from 'react';
import { fetchProjectImages, fetchProjectImagesBatch } from '../api';
import type { ProjectData, ProjectImages } from '../types/api';

// Les états de chargement sont dérivés : on mémorise la clé de la dernière
// requête terminée et on la compare à la requête courante, au lieu d'appeler
// setState de façon synchrone au début des effets.

// Hook pour gérer le chargement d'image d'un projet individuel
export const useProjectImage = (project: ProjectData, lang: 'fr' | 'en' = 'fr') => {
  const [imageData, setImageData] = useState<ProjectImages | null>(null);
  const [settled, setSettled] = useState<{ key: string; error: string | null } | null>(null);

  const needsImages = Boolean(project.hasImage || project.hasScreenshots);
  const requestKey = `${project.name}|${lang}`;

  useEffect(() => {
    if (!needsImages) {
      return; // Pas d'images à charger
    }

    let cancelled = false;

    fetchProjectImages(project.name, lang)
      .then(data => {
        if (cancelled) return;
        setImageData(data);
        setSettled({ key: requestKey, error: null });
      })
      .catch(error => {
        if (cancelled) return;
        console.error(`Failed to load images for ${project.name}:`, error);
        setSettled({ key: requestKey, error: 'Erreur de chargement des images' });
      });

    return () => {
      cancelled = true;
    };
  }, [needsImages, project.name, lang, requestKey]);

  const isCurrent = settled?.key === requestKey;

  return {
    imageData,
    isLoadingImage: needsImages && !isCurrent,
    imageError: isCurrent ? settled.error : null,
    hasImage: project.hasImage,
    hasScreenshots: project.hasScreenshots
  };
};

// Hook pour gérer le chargement d'images de plusieurs projets en batch
export const useProjectImagesBatch = (projects: ProjectData[], lang: 'fr' | 'en' = 'fr') => {
  const [imagesData, setImagesData] = useState<Map<string, ProjectImages>>(new Map());
  const [settled, setSettled] = useState<{ key: string; error: string | null } | null>(null);

  // Projets qui ont des images, sous forme de clé stable (une nouvelle
  // référence de tableau avec les mêmes projets ne relance pas la requête)
  const namesKey = projects
    .filter(p => p.hasImage || p.hasScreenshots)
    .map(p => p.name)
    .join('\n');
  const requestKey = `${lang}|${namesKey}`;

  useEffect(() => {
    if (namesKey === '') {
      return; // Pas d'images à charger
    }

    let cancelled = false;
    const projectNames = namesKey.split('\n');

    fetchProjectImagesBatch(projectNames, lang)
      .then(batchData => {
        if (cancelled) return;
        const imageMap = new Map<string, ProjectImages>();
        batchData.forEach(imageData => {
          imageMap.set(imageData.id, imageData);
        });
        setImagesData(imageMap);
        setSettled({ key: requestKey, error: null });
      })
      .catch(error => {
        if (cancelled) return;
        console.error('Failed to load batch images:', error);
        setSettled({ key: requestKey, error: 'Erreur de chargement des images' });
      });

    return () => {
      cancelled = true;
    };
  }, [namesKey, lang, requestKey]);

  const isCurrent = settled?.key === requestKey;

  const getProjectImage = (projectName: string): ProjectImages | null => {
    return imagesData.get(projectName) || null;
  };

  return {
    imagesData,
    isLoadingImages: namesKey !== '' && !isCurrent,
    imagesError: isCurrent ? settled.error : null,
    getProjectImage
  };
};

// Hook combiné pour un projet avec toutes ses données
export const useProjectWithImages = (projectName: string, lang: 'fr' | 'en' = 'fr') => {
  const [projectData, setProjectData] = useState<ProjectData | null>(null);
  const [imageData, setImageData] = useState<ProjectImages | null>(null);
  // Clé de la requête dont le projet a été reçu (les images peuvent encore charger)
  const [projectKey, setProjectKey] = useState<string | null>(null);
  // Clé de la requête entièrement terminée (projet + images), avec son erreur éventuelle
  const [settled, setSettled] = useState<{ key: string; error: string | null } | null>(null);

  const requestKey = `${projectName}|${lang}`;

  useEffect(() => {
    let cancelled = false;

    // Simuler l'appel API pour un projet spécifique
    // En réalité, vous devriez avoir une fonction fetchProjectByName
    import('../api').then(({ fetchProjectByName }) => {
      return fetchProjectByName(projectName, lang);
    })
      .then(project => {
        if (cancelled) return null;
        if (project) {
          setProjectData(project);
          setProjectKey(requestKey);

          // Si le projet a des images, les charger séparément
          if (project.hasImage || project.hasScreenshots) {
            return fetchProjectImages(project.name, lang);
          }
          return null;
        }
        throw new Error('Projet non trouvé');
      })
      .then(images => {
        if (cancelled) return;
        if (images) {
          setImageData(images);
        }
        setSettled({ key: requestKey, error: null });
      })
      .catch(error => {
        if (cancelled) return;
        console.error('Error loading project:', error);
        setSettled({ key: requestKey, error: error.message });
      });

    return () => {
      cancelled = true;
    };
  }, [projectName, lang, requestKey]);

  const isCurrent = settled?.key === requestKey;
  // Comme avant : le projet reste "en chargement" jusqu'à la fin de toute la chaîne
  const isLoadingProject = !isCurrent;
  const isLoadingImage =
    !isCurrent &&
    projectKey === requestKey &&
    !!projectData &&
    (projectData.hasImage || projectData.hasScreenshots);

  return {
    projectData,
    imageData,
    isLoading: isLoadingProject || isLoadingImage,
    isLoadingProject,
    isLoadingImage,
    error: isCurrent ? settled.error : null
  };
};

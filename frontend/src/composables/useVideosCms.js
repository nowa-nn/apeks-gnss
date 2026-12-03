import { createCmsDocument, useCmsEditor } from './useCmsEditor.js';
import { cloneDefaultVideos, mergeVideosWithDefaults } from '../data/videos.js';

const videosDoc = createCmsDocument('videos', cloneDefaultVideos, mergeVideosWithDefaults);

export function useVideosCms() {
  const editor = useCmsEditor();

  function addVideoCard() {
    videosDoc.data.value.items.push({
      id: `vid-${Date.now()}`,
      title: 'Новый видеообзор APEKS',
      description: 'Краткое описание видеоролика или полевых испытаний.',
      duration: '2 мин',
      image: 'assets/video_preview_lineup.jpg',
      linkText: 'Смотреть видео',
      videoUrl: '',
      contactSubject: 'Видео APEKS',
    });
    editor.selectTarget('videosCard', videosDoc.data.value.items.length - 1, 'videos');
  }

  return {
    ...editor,
    videosData: videosDoc.data,
    videosMeta: videosDoc.publishedMeta,
    videosHistory: videosDoc.history,
    isVideosDirty: videosDoc.isDirty,
    loadPublicVideos: videosDoc.loadPublic,
    loadAdminVideos: videosDoc.loadAdmin,
    addVideoCard,
  };
}

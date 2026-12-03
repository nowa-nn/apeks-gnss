import { createCmsDocument, useCmsEditor } from './useCmsEditor.js';
import { cloneDefaultServices, mergeServicesWithDefaults } from '../data/services.js';

const servicesDoc = createCmsDocument('services', cloneDefaultServices, mergeServicesWithDefaults);

export function useServicesCms() {
  const editor = useCmsEditor();

  function addServiceCard() {
    servicesDoc.data.value.items.push({
      id: `srv-${Date.now()}`,
      title: 'Новая услуга APEKS',
      shortDesc: 'Краткое описание услуги для карточки.',
      fullDesc: 'Подробные условия предоставления услуги и порядок обращения.',
      features: [],
      terms: '',
      actionText: 'Отправить заявку',
      modalSubject: 'Заявка на услугу',
    });
    editor.selectTarget('servicesCard', servicesDoc.data.value.items.length - 1, 'services');
  }

  return {
    ...editor,
    servicesData: servicesDoc.data,
    servicesMeta: servicesDoc.publishedMeta,
    servicesHistory: servicesDoc.history,
    isServicesDirty: servicesDoc.isDirty,
    loadPublicServices: servicesDoc.loadPublic,
    loadAdminServices: servicesDoc.loadAdmin,
    addServiceCard,
  };
}

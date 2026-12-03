import { createCmsDocument, useCmsEditor } from './useCmsEditor.js';
import { cloneDefaultInstructions, mergeInstructionsWithDefaults } from '../data/instructions.js';

const instructionsDoc = createCmsDocument(
  'instructions',
  cloneDefaultInstructions,
  mergeInstructionsWithDefaults
);

export function useInstructions() {
  const editor = useCmsEditor();

  function addInstructionCard() {
    instructionsDoc.data.value.items.push({
      id: `inst-${Date.now()}`,
      title: 'Новая инструкция или ПО',
      category: 'Документация',
      description: 'Краткое описание руководства или установочного пакета.',
      fileType: 'PDF',
      fileSize: '',
      version: 'v1.0',
      date: '',
      downloadUrl: '',
      fileName: 'document.pdf',
    });
    editor.selectTarget('instructionsCard', instructionsDoc.data.value.items.length - 1, 'instructions');
  }

  return {
    ...editor,
    instructionsData: instructionsDoc.data,
    instructionsMeta: instructionsDoc.publishedMeta,
    instructionsHistory: instructionsDoc.history,
    isInstructionsDirty: instructionsDoc.isDirty,
    loadPublicInstructions: instructionsDoc.loadPublic,
    loadAdminInstructions: instructionsDoc.loadAdmin,
    addInstructionCard,
  };
}

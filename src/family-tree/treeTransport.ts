import {
  createEdge,
  createPerson,
  deleteEdge,
  deletePerson,
  getTree,
  markSelf,
  updateEdge,
  updatePerson,
  updatePositions,
  updateTreeName,
  uploadPhoto,
} from './treeApi'
import type { TreeTransport } from './TreeSession'

/** The production adapter at TreeSession's transport seam. Tests supply their own. */
export function httpTreeTransport(treeId: string): TreeTransport {
  return {
    load: async () => {
      const detail = await getTree(treeId)
      return {
        name: detail.name,
        nodes: detail.nodes,
        edges: detail.edges,
        role: detail.myRole,
        myPersonId: detail.myPersonId,
        takenPersonIds: detail.takenPersonIds,
      }
    },
    createPerson: (patch) => createPerson(treeId, patch),
    updatePerson: async (personId, patch) => {
      await updatePerson(treeId, personId, patch)
    },
    updatePositions: (positions) => updatePositions(treeId, positions),
    deletePerson: (personId) => deletePerson(treeId, personId),
    deleteEdge: (edgeId) => deleteEdge(treeId, edgeId),
    createEdge: (edge) => createEdge(treeId, edge),
    updateEdge: (edgeId, patch) => updateEdge(treeId, edgeId, patch),
    rename: (name) => updateTreeName(treeId, name),
    uploadPhoto: (picture) => uploadPhoto(treeId, picture),
    markSelf: (personId) => markSelf(treeId, personId),
  }
}

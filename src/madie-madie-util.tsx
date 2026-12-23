/*
  This is our index.
  We need to register and export anything we want our spa suite to have access to
  rxjs here can track state and deliver it across multipe apps listening to the same instance.
  if we want other apps to use functions defined here, we need to
    update types file with expected values in each app consuming
*/
import useServiceConfig from "./api/useServiceConfig";
export {
  MadieAlert,
  MinimizedAlertsProvider,
  MinimizedAlertsControl,
} from "./components/alerts/MinimizedAlerts";
import { getOktaConfig, getServiceConfig } from "./Config/Config";
import {
  ServiceContext,
  ApiContextConsumer,
  ApiContextProvider,
  type OktaConfig,
} from "./api/ServiceContext";

import { default as useKeyPress } from "./hooks/useKeyPress";
import { default as useOktaTokens } from "./hooks/useOktaTokens";
import { default as useOnClickOutside } from "./hooks/useOnClickOutside";
import wafIntercept from "./util/wafIntercept";
import { measureStore } from "./Store/measureStore";
import { cqlLibraryStore } from "./Store/cqlLibraryStore";
import { routeHandlerStore } from "./Store/routeHandlerStore";
import { featureFlagsStore } from "./Store/featureFlagStore";
import { userRolesStore } from "./Store/userRolesStore";
import { adminUserStore } from "./Store/adminUserStore";
import {
  default as useTerminologyServiceApi,
  TerminologyServiceApi,
  type ValueSetDisplayForAdmin,
  type CodeSystem,
  CodeSystemJobStatus,
  type CodeSystemJobState,
  FailedCodeSystemStatus,
  type FailedCodeSystem,
  type FailedCodeSystemRun,
  type CreateCodeSystemRequest,
  type Version,
  type ValueSetSearchParams,
  type FhirValueSetSearchParams,
  type ValueSetExpansionParams,
} from "./api/useTerminologyServiceApi";
import {
  default as useFhirElmTranslationServiceApi,
  FhirElmTranslationServiceApi,
  type RelevantElement,
} from "./api/useFhirElmTranslationServiceApi";
import {
  default as useQdmElmTranslationServiceApi,
  QdmElmTranslationServiceApi,
} from "./api/useQdmElmTranslationServiceApi";
import { default as useMeasureServiceApi } from "./api/useMeasureServiceApi";
import { default as useMeasureReviewServiceApi } from "./api/useMeasureReviewServiceApi";
import {
  default as useUserServiceApi,
  type UserExportRequest,
} from "./api/useUserServiceApi";
import { default as useCqlLibraryServiceApi } from "./api/useCqlLibraryServiceApi";
import { default as useCqlLibraryReviewServiceApi } from "./api/useCqlLibraryReviewServiceApi";
import { default as useOrganizationApi } from "./api/useOrganizationApi";
import { useDocumentTitle } from "./hooks/useDocumentTitle";
import { default as useOwnerName } from "./hooks/useOwnerName";
import { default as checkUserCanEdit } from "./util/useCheckCanEdit";
import { default as checkUserCanDelete } from "./util/useCheckCanDelete";
import { default as checkExternalLibrary } from "./util/useCheckExternalLibrary";
import { useFeatureFlags } from "./hooks/useFeatureFlags";
import { useUserRoles } from "./hooks/useUserRoles";
import { getOidFromString } from "./util/terminologyUtils";
import { shouldShowReviewCommentLink } from "./util/reviewCommentVisibility";
import { formatCmsId, padCmsId } from "./util/cmsIdFormatter";
import {
  validateCompositeMeasure,
  getCompositeValidationErrors,
  getAllowedScoringTypes,
  compositeScoringValues,
  COMPOSITE_VALIDATION_MESSAGES,
} from "./util/compositeMeasureValidation";
import axios from "./api/axios-instance";
import { useIsRoleOrFeatureEnabled } from "./hooks/useIsRoleOrFeatureEnabled";
import {
  ExportAction,
  ViewHRAction,
  HistoryAction,
  CompareVersionsAction,
  ChangeVersionAction,
  CloneAction,
  ExportDialog,
  ExportIcon,
  ExportMeasureDialog,
  ViewHRModal,
  ViewMeasureHistoryDialog,
  CompareVersionsDialog,
  getNewestMeasureInstance,
  exportMeasure,
  downloadZipFile,
  generateTimestampedFileName,
  parseErrorMessageFromBlob,
  EXPORT_FAILURE_MESSAGE,
  ShareAction,
  ShareDialog,
  TransferAction,
  TransferDialog,
  ChangeVersionDialog,
} from "./components/measureActions";
import {
  LibraryShareDialog,
  LibraryShareAction,
  LibraryHistoryDialog,
  LibraryHistoryAction,
  LibraryCompareVersionsDialog,
  LibraryCompareVersionsAction,
  LibraryTransferDialog,
  LibraryTransferAction,
  LibraryChangeVersionAction,
  LibraryChangeVersionDialog,
} from "./components/libraryActions";
import {
  ManageReviewDialog,
  REVIEW_STATUS_OPTIONS,
  ReviewCommentLink,
  CommentsFlyoutPanel,
} from "./components/reviewActions";
import { default as useReviewComments } from "./hooks/useReviewComments";
import { REVIEW_ACTIVE_STATUSES } from "./util/reviewReadiness";
import { countComments, countUnreadComments } from "./util/commentCounts";

export {
  useServiceConfig,
  getServiceConfig,
  getOktaConfig,
  ServiceContext,
  useKeyPress,
  useOktaTokens,
  useOnClickOutside,
  measureStore,
  cqlLibraryStore,
  routeHandlerStore,
  featureFlagsStore,
  userRolesStore,
  adminUserStore,
  useTerminologyServiceApi,
  TerminologyServiceApi,
  ValueSetSearchParams,
  FhirValueSetSearchParams,
  ValueSetExpansionParams,
  useFhirElmTranslationServiceApi,
  FhirElmTranslationServiceApi,
  RelevantElement,
  useQdmElmTranslationServiceApi,
  QdmElmTranslationServiceApi,
  ValueSetDisplayForAdmin,
  CodeSystem,
  CodeSystemJobStatus,
  CodeSystemJobState,
  FailedCodeSystemStatus,
  FailedCodeSystem,
  FailedCodeSystemRun,
  CreateCodeSystemRequest,
  Version,
  useMeasureServiceApi,
  useMeasureReviewServiceApi,
  useUserServiceApi,
  UserExportRequest,
  useCqlLibraryServiceApi,
  useCqlLibraryReviewServiceApi,
  useOrganizationApi,
  useDocumentTitle,
  useOwnerName,
  checkUserCanEdit,
  checkUserCanDelete,
  checkExternalLibrary,
  useFeatureFlags,
  useUserRoles,
  shouldShowReviewCommentLink,
  getOidFromString,
  formatCmsId,
  padCmsId,
  wafIntercept,
  validateCompositeMeasure,
  getCompositeValidationErrors,
  getAllowedScoringTypes,
  compositeScoringValues,
  COMPOSITE_VALIDATION_MESSAGES,
  axios,
  ApiContextConsumer,
  ApiContextProvider,
  OktaConfig,
  useIsRoleOrFeatureEnabled,
  ExportAction,
  ViewHRAction,
  HistoryAction,
  CompareVersionsAction,
  ChangeVersionAction,
  CloneAction,
  ExportDialog,
  ExportIcon,
  ExportMeasureDialog,
  ViewHRModal,
  ViewMeasureHistoryDialog,
  CompareVersionsDialog,
  LibraryShareAction,
  LibraryHistoryDialog,
  LibraryHistoryAction,
  LibraryCompareVersionsDialog,
  LibraryCompareVersionsAction,
  LibraryShareDialog,
  LibraryTransferDialog,
  LibraryTransferAction,
  LibraryChangeVersionAction,
  LibraryChangeVersionDialog,
  ManageReviewDialog,
  REVIEW_STATUS_OPTIONS,
  ReviewCommentLink,
  CommentsFlyoutPanel,
  useReviewComments,
  countComments,
  countUnreadComments,
  REVIEW_ACTIVE_STATUSES,
  getNewestMeasureInstance,
  exportMeasure,
  downloadZipFile,
  generateTimestampedFileName,
  parseErrorMessageFromBlob,
  EXPORT_FAILURE_MESSAGE,
  ShareAction,
  ShareDialog,
  TransferAction,
  TransferDialog,
  ChangeVersionDialog,
};

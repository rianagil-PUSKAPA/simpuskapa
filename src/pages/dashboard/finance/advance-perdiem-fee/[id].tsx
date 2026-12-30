/* eslint-disable tailwindcss/no-custom-classname */
import { resolveAuthToken, safeDecodeJwt } from '@/utils/ssrAuth'
import { PaymentDiscussionLauncher } from '@/components/PaymentDiscussionLauncher'
import { SafeHtml } from '@/components/SafeHtml'
import { ProjectActivityModified } from '@/layout/program/budget-needs/BudgetNeedsList'
import { cn } from '@/lib/utils'
import { useDashboardContext } from '@/providers/DashboardProvider'
import ProgramRoleAccessControlProvider, { accessActionType, programTasks } from '@/providers/ProgramRoleAccessControl'
import { BucketsEnum } from '@/shared/file.system'
import { PRApprovalBy, PRApprovalStatus, PRFinanceCheckingStatus, PRTypes } from '@/shared/pr.type'
import { RoleDefinition } from '@/shared/role.access'
import { BucketsUnion, CurrencyUnion, DynamicProgressType } from '@/types/global'
import { theme } from '@/types/themes'
import { createAPIConfig } from '@/utils/apiAuthToken'
import { detailRequisition, fileApi, getOpenUrl, paymentRequestApi, vendorExternalApi } from '@/utils/apiRequestHelper'
import { MAIN_URL_FE } from '@/utils/constant'
import {
  calculateTotalAdvancePaymentRequest,
  calculateUnitCostPerActivity,
  checkIsLoggedInRoleAll,
  dateFormatToISO,
  formatCurrency,
  isMoreThan24Hours,
  snakeCase,
} from '@/utils/globalHelper'
import { Log } from '@sdk'
import axios from 'axios'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import utc from 'dayjs/plugin/utc'
import { GetServerSideProps } from 'next'
import { NextSeo } from 'next-seo'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'
import { Controller, FieldErrors, SubmitHandler, useForm } from 'react-hook-form'
import { toast } from 'react-toastify'
import {
  FilesApi,
  MetadataApi,
  PRApprovalStatusRequest,
  PRAttachment,
  PaymentReport,
  PaymentRequestApi,
  PaymentRequestDetail as PaymentRequestDetailType,
  ProgramApi,
  ProgramDetail,
  RequisitionFormApi,
  RequisitionFormDetail,
  VendorDto,
} from 'sdk/api'

dayjs.extend(relativeTime)
dayjs.extend(utc)

const Badge: any = dynamic(() => import('@/components/Badge').then((mod) => mod.Badge))
const Button: any = dynamic(() => import('@/components/Button').then((mod) => mod.Button))
const DatePickerCalendar: any = dynamic(() =>
  import('@/components/DatePickerCalendar').then((mod) => mod.DatePickerCalendar),
)
const Drawer: any = dynamic(() => import('@/components/Drawer').then((mod) => mod.Drawer))
const FilePreview: any = dynamic(() => import('@/components/FilePreview').then((mod) => mod.FilePreview))
const SwitchableUploadField: any = dynamic(() =>
  import('@/components/SwitchableUploadField').then((mod) => mod.SwitchableUploadField),
)
const Modal: any = dynamic(() => import('@/components/Modal').then((mod) => mod.Modal))
const AlertCircleIcon: any = dynamic(() =>
  import('@/components/icon/AlertCircleIcon').then((mod) => mod.AlertCircleIcon),
)
const AlertTriangleIcon: any = dynamic(() =>
  import('@/components/icon/AlertTriangleIcon').then((mod) => mod.AlertTriangleIcon),
)
const CheckAquareBrokenIcon: any = dynamic(() =>
  import('@/components/icon/CheckAquareBrokenIcon').then((mod) => mod.CheckAquareBrokenIcon),
)
const FileSearch02Icon: any = dynamic(() =>
  import('@/components/icon/FileSearch02Icon').then((mod) => mod.FileSearch02Icon),
)
const LinkExternal02Icon: any = dynamic(() =>
  import('@/components/icon/LinkExternal02Icon').then((mod) => mod.LinkExternal02Icon),
)
const PlusIcon: any = dynamic(() => import('@/components/icon/PlusIcon').then((mod) => mod.PlusIcon))
const Save01Icon: any = dynamic(() => import('@/components/icon/Save01Icon').then((mod) => mod.Save01Icon))
const Trash01Icon: any = dynamic(() => import('@/components/icon/Trash01Icon').then((mod) => mod.Trash01Icon))
const XCloseIcon: any = dynamic(() => import('@/components/icon/XCloseIcon').then((mod) => mod.XCloseIcon))
const Dashboard: any = dynamic(() => import('@/layout/Dashboard').then((mod) => mod.Dashboard))

type Props = {
  programDetail: ProgramDetail
  rfDetail: RequisitionFormDetail
  prDetail: PaymentRequestDetailType
  buttonDisabled: boolean
  buttonHidden: boolean
  paymentRequestLogs: Log[]
  isHeadOfFinance: boolean
}

type ModalStatement = {
  checkingPaymentRejected: boolean
  deleteConfirmationModal: boolean
  confirmationFinanceCheckerModal: boolean
}

export const AdvancePerdiemFeeDetail = ({
  programDetail,
  rfDetail,
  prDetail,
  buttonDisabled,
  buttonHidden,
  paymentRequestLogs,
  isHeadOfFinance,
}: Props) => {
  const router = useRouter()
  const {
    handleRequisitionBudgetToPaymentRequest,
    handleProjectToPaymentRequest,
    handlePaymentRequestIdentifier,
    userLoggedinInformation,
  } = useDashboardContext()

  const breadcrumbUrl = useMemo(() => {
    const allowedRoles = [RoleDefinition.HEAD_OF_FINANCE, RoleDefinition.FINANCE_TEAM, RoleDefinition.SUPERADMIN]
    return allowedRoles.includes(userLoggedinInformation?.role) ? '/dashboard/finance/payment-request' : ''
  }, [userLoggedinInformation])

  const [requestedByAvatar, setRequestedByAvatar] = useState(
    `${process.env.NEXT_PUBLIC_ASSETS}/svg/avatar-placeholder.svg`,
  )
  const [programManagerAvatar, setProgramManagerAvatar] = useState(
    `${process.env.NEXT_PUBLIC_ASSETS}/svg/avatar-placeholder.svg`,
  )
  const [budgetControllerAvatar, setBudgetControllerAvatar] = useState(
    `${process.env.NEXT_PUBLIC_ASSETS}/svg/avatar-placeholder.svg`,
  )
  const [financeTeamPreAvatar, setFinanceTeamPreAvatar] = useState(
    `${process.env.NEXT_PUBLIC_ASSETS}/svg/avatar-placeholder.svg`,
  )
  const [financeTeamPostAvatar, setFinanceTeamPostAvatar] = useState(
    `${process.env.NEXT_PUBLIC_ASSETS}/svg/avatar-placeholder.svg`,
  )
  const [additionalAttachmentDrawer, setAdditionalAttachmentDrawer] = useState(false)
  const [vendorInformationDrawer, setVendorInformationDrawer] = useState(false)
  const [bankAccountDrawer, setBankAccountDrawer] = useState(false)
  const [attachments, setAttachments] = useState<PRAttachment[] | null>(null)
  const [vendorTypes, setVendorTypes] = useState<string[]>([])
  const [vendorDetail, setVendorDetail] = useState<VendorDto | null>(null)
  const [isOpenModal, setIsOpenModal] = useState<ModalStatement | null>({
    checkingPaymentRejected: false,
    deleteConfirmationModal: false,
    confirmationFinanceCheckerModal: false,
  })
  const [tempProgressUpload, setTempProgressUpload] = useState<DynamicProgressType>({})
  const [formFinanceProcessAttachmentDrawer, setFormFinanceProcessAttachmentDrawer] = useState(false)
  const [viewLogActivityDrawer, setViewLogActivityDrawer] = useState(false)
  const [proofOfPayment, setProofOfPayment] = useState([])
  const [spendingDeadline, setSpendingDeadline] = useState<Date | null>(null)
  const [detailFinanceProcessAttachmentDrawer, setDetailFinanceProcessAttachmentDrawer] = useState(false)
  const [loadingButtonStatement, setLoadingButtonStatement] = useState<{
    editPayment: boolean
    markAsGoingCheck: boolean
    markAsChecked: boolean
    markProcessedToFinanceProcess: boolean
    unmarkProcessedToFinanceProcess: boolean
    unmarkCheckingPayment: boolean
    PMBCApproval: boolean
    PMBCFinanceRejection: boolean
    deletePayment: boolean
    submitReport: boolean
    createTravelExpense: boolean
  }>({
    editPayment: false,
    markAsGoingCheck: false,
    markAsChecked: false,
    markProcessedToFinanceProcess: false,
    unmarkProcessedToFinanceProcess: false,
    unmarkCheckingPayment: false,
    PMBCApproval: false,
    PMBCFinanceRejection: false,
    deletePayment: false,
    submitReport: false,
    createTravelExpense: false,
  })
  const [switchTogglableButton, setSwitchTogglableButton] = useState<{
    proof_of_payment_doc: boolean
  }>({
    proof_of_payment_doc: false,
  })

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PRApprovalStatusRequest>()

  const {
    handleSubmit: handleSubmitPaymentReport,
    control: controlPaymentReport,
    setValue: setValuePaymentReport,
    formState: { errors: errorsPaymentReport },
  } = useForm<PaymentReport>()

  const handleCreateTravelExpenses = async () => {
    setLoadingButtonStatement((prev) => ({
      ...prev,
      createTravelExpense: true,
    }))
    const detailRequisitionForm = await detailRequisition(programDetail.id, prDetail.projects[0].id, rfDetail.id)

    const requisitionProjects = detailRequisitionForm.projects
    const filteredActivities = requisitionProjects.flatMap((project) =>
      project.activities
        .filter((activity) => activity.budgets.some((budget) => budget.id))
        .map((activity) => ({
          ...activity,
          budgets: activity.budgets.filter((budget) => budget.id),
        })),
    )

    const projectWithChecked = requisitionProjects.find((item) =>
      item.activities.some((activity) => activity.budgets.some((budget) => budget.id)),
    )

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { activities, ...itemWithoutActivities } = projectWithChecked

    handleRequisitionBudgetToPaymentRequest(filteredActivities as unknown as ProjectActivityModified[])
    handleProjectToPaymentRequest(itemWithoutActivities)

    handlePaymentRequestIdentifier('TE')
    router.push(`/dashboard/finance/payment-request/te/${programDetail.id}/${prDetail.projects[0].id}/${rfDetail.id}`)

    setLoadingButtonStatement((prev) => ({
      ...prev,
      createTravelExpense: false,
    }))
  }

  const rejectPaymentSubmit = async (formInput: PRApprovalStatusRequest) => {
    setLoadingButtonStatement((prev) => ({
      ...prev,
      PMBCFinanceRejection: true,
    }))

    const isFinanceChecker = userLoggedinInformation.employee_id === prDetail.finance_checking_process_by.id

    if (isFinanceChecker) {
      const rejectPaymentRequest = paymentRequestApi.pRControllerMarkPaymentRequestCheckingNeedRevision(prDetail.id, {
        note: formInput.rejection_note,
      })

      toast.promise(rejectPaymentRequest, {
        pending: `Rejecting advance perdiem fee`,
        success: `Advance perdiem fee rejected`,
        error: `Failed to reject advance perdiem fee`,
      })

      rejectPaymentRequest.finally(() => {
        closeRejectPayment()
        router.replace(router.asPath)

        setTimeout(() => {
          setLoadingButtonStatement((prev) => ({
            ...prev,
            PMBCFinanceRejection: false,
          }))
        }, 3000)
      })
    } else {
      const rejectPaymentRequest = paymentRequestApi.pRControllerApprovalPaymentRequest(prDetail.id, {
        approved_by: PRApprovalBy.PM,
        status: PRApprovalStatus.REJECTED,
        rejection_note: formInput.rejection_note,
      })

      toast.promise(rejectPaymentRequest, {
        pending: `Rejecting advance perdiem fee`,
        success: `Advance perdiem fee rejected`,
        error: `Failed to reject advance perdiem fee`,
      })

      rejectPaymentRequest.finally(() => {
        closeRejectPayment()
        router.replace(router.asPath)

        setTimeout(() => {
          setLoadingButtonStatement((prev) => ({
            ...prev,
            PMBCFinanceRejection: false,
          }))
        }, 3000)
      })
    }
  }

  const handleFinanceCheckingStatus = (value: PRFinanceCheckingStatus) => {
    if (prDetail.finance_checking_process_status !== PRFinanceCheckingStatus.CHECKED) {
      if (
        userLoggedinInformation?.role?.some(
          (role) => role === RoleDefinition.FINANCE_TEAM || role === RoleDefinition.HEAD_OF_FINANCE,
        ) ||
        userLoggedinInformation?.role?.includes(RoleDefinition.HEAD_OF_FINANCE) ||
        userLoggedinInformation?.role?.includes(RoleDefinition.HEAD_OF_FINANCE) ||
        userLoggedinInformation?.role?.includes(RoleDefinition.HEAD_OF_FINANCE)
      ) {
        switch (value) {
          case PRFinanceCheckingStatus.CHECKING:
            const ongoingCheckingRequest = paymentRequestApi.pRControllerMarkPaymentRequestOnChecking(prDetail.id)

            toast.promise(ongoingCheckingRequest, {
              pending: `Marking advance perdiem fee as ongoing check`,
              success: `Advance perdiem fee marked as ongoing check`,
              error: 'Failed to marking advance perdiem fee as ongoing check',
            })

            ongoingCheckingRequest.finally(() => {
              router.replace(router.asPath)
            })

            break
          case PRFinanceCheckingStatus.CHECKED:
            const ongoingCheckedRequest = paymentRequestApi.pRControllerMarkPaymentRequestCheckingPassed(prDetail.id)

            toast.promise(ongoingCheckedRequest, {
              pending: `Marking advance perdiem fee as checked`,
              success: `Advance perdiem fee marked as checked`,
              error: 'Failed to marking advance perdiem fee as checked',
            })

            ongoingCheckedRequest.finally(() => {
              router.replace(router.asPath)
            })

            break

          default:
            break
        }
      } else {
        toast.warning('Only finance team can do this action')
      }
    } else {
      if (prDetail.program_manager_approval !== PRApprovalStatus.APPROVED) {
        toast.warning('Payment need to be approved by project manager first')
        return false
      }
    }
  }

  const openDeleteConfirmationModal = () => {
    setIsOpenModal((prev: ModalStatement) => ({
      ...prev,
      deleteConfirmationModal: true,
    }))
  }

  const closeDeleteConfirmationModal = () => {
    setIsOpenModal((prev: ModalStatement) => ({
      ...prev,
      deleteConfirmationModal: false,
    }))
  }

  const submitReport: SubmitHandler<PaymentReport> = async (formInput) => {
    setLoadingButtonStatement((prev) => ({ ...prev, submitReport: true }))
    let fileNameS3 = ''

    if (!switchTogglableButton.proof_of_payment_doc) {
      const bucketName = BucketsEnum.pr_attachment
      const presignUrl = await fileApi.fileControllerGetPresignUrl(proofOfPayment[0].name, bucketName)

      fileNameS3 = String(presignUrl.data.data).split('::')[0]
      const identifier = 'report_documents'

      await axios.put(String(presignUrl.data.data).split('::')[1], proofOfPayment[0], {
        headers: {
          'Content-Type': proofOfPayment[0].type,
        },
        onUploadProgress: (e) => {
          const percentCompleted = Math.round((e.loaded * 100) / e.total)

          setTempProgressUpload((prev) => ({
            ...prev,
            [identifier]: {
              bucketName,
              progress: percentCompleted,
              identifier,
            },
          }))
        },
      })
    }

    const submitValues = {
      payment_date: dateFormatToISO(dayjs(formInput.payment_date).utc().format()),
      report_documents: switchTogglableButton.proof_of_payment_doc
        ? [`${formInput.report_documents}`]
        : [`${BucketsEnum.pr_attachment}/${fileNameS3}`],
    }

    // console.log('submitValues', submitValues)
    // return false

    const paymentReport = paymentRequestApi.pRControllerCreatePaymentReport(prDetail.id, submitValues)
    const paymentMarkAsPaid = paymentRequestApi.pRControllerMarkAsPaid(prDetail.id)

    toast.promise(paymentMarkAsPaid, {
      pending: 'Creating finance payment report',
      success: 'Finance payment report created 🎉',
      error: 'Promise rejected 🤯',
    })

    Promise.all([paymentReport, paymentMarkAsPaid]).finally(() => {
      router.replace(router.asPath)
      setLoadingButtonStatement((prev) => ({ ...prev, submitReport: false }))
      closeFormFinanceProcessAttachmentDrawer()
    })
  }

  const errorSubmitReport = async (error: FieldErrors<PaymentReport>) => {
    if (error.report_documents || error.payment_date) {
      openFormFinanceProcessAttachmentDrawer()
    }
  }

  const deletePayment = () => {
    setLoadingButtonStatement((prev) => ({ ...prev, deletePayment: true }))
    const deletedPayment = paymentRequestApi.pRControllerDeletePaymentRequest(prDetail.id)

    toast.promise(deletedPayment, {
      pending: 'Deleting payment',
      success: 'Payment deleted successfully',
      error: 'Promise rejected 🤯',
    })

    deletedPayment.finally(() => {
      router.replace('/dashboard/finance/payment-request')

      setTimeout(() => {
        setLoadingButtonStatement((prev) => ({ ...prev, deletePayment: false }))
      }, 3000)
    })
  }

  const openRejectPayment = () => {
    setIsOpenModal((prev: ModalStatement) => ({
      ...prev,
      checkingPaymentRejected: true,
    }))
  }

  const closeRejectPayment = () => {
    setIsOpenModal((prev: ModalStatement) => ({
      ...prev,
      checkingPaymentRejected: false,
    }))
  }

  const openViewLogActivityDrawer = () => {
    setViewLogActivityDrawer(true)
  }

  const openFormFinanceProcessAttachmentDrawer = () => {
    setFormFinanceProcessAttachmentDrawer(true)
  }
  const openDetailFinanceProcessAttachmentDrawer = () => {
    setDetailFinanceProcessAttachmentDrawer(true)
  }

  const closeFormFinanceProcessAttachmentDrawer = () => {
    setFormFinanceProcessAttachmentDrawer(false)
  }

  const closeAdditionalAttachmentDrawer = () => {
    setAdditionalAttachmentDrawer(false)
  }
  const closeVendorInformationDrawer = () => {
    setVendorInformationDrawer(false)
  }
  const openBankInformationDrawer = () => {
    setBankAccountDrawer(true)
  }
  const closeBankInformationDrawer = () => {
    setBankAccountDrawer(false)
  }

  const approvePaymentDetail = async (status: PRApprovalStatus) => {
    if (prDetail.finance_checking_process_status !== PRFinanceCheckingStatus.CHECKED) {
      toast.warning('This advance perdiem fee need to be approved by finance team first', {
        autoClose: 10000,
        icon: <AlertTriangleIcon className="h-5 w-5 stroke-warning-500" />,
      })
      return false
    }

    const approvalRequest = paymentRequestApi.pRControllerApprovalPaymentRequest(prDetail.id, {
      approved_by: PRApprovalBy.PM.toString(),
      status: status.toString(),
    } as PRApprovalStatusRequest)

    toast.promise(approvalRequest, {
      pending: `Processing advance perdiem fee approval`,
      success: `Advance perdiem fee ${status}`,
      error: 'Failed to approve advance perdiem fee',
    })

    approvalRequest.finally(() => {
      router.replace(router.asPath)
    })
  }

  const markProcessedPayment = async () => {
    const markProcessedPaymentRes = paymentRequestApi.pRControllerMarkProcessedPaymentRequest(prDetail.id)

    toast.promise(markProcessedPaymentRes, {
      pending: `Marking payment as processed`,
      success: `Payment marked as processed`,
      error: 'Failed to mark payment as processed',
    })

    markProcessedPaymentRes.finally(() => {
      router.replace(router.asPath)
    })
  }

  const unmarkCheckingPaymentHandler = async () => {
    setLoadingButtonStatement((prev) => ({
      ...prev,
      unmarkCheckingPayment: true,
    }))

    const unmarkCheckingPaymentRes = paymentRequestApi.pRControllerUnMarkPaymentRequestOnChecking(prDetail.id)

    toast.promise(unmarkCheckingPaymentRes, {
      pending: `Unmarking checking payment`,
      success: `Payment checking unmarked`,
      error: 'Failed to unmark payment',
    })

    unmarkCheckingPaymentRes.finally(() => {
      router.replace(router.asPath)
      setLoadingButtonStatement((prev) => ({
        ...prev,
        unmarkCheckingPayment: false,
      }))
    })
  }

  const unmarkProcessedPayment = async () => {
    const unmarkProcessedPaymentRes = paymentRequestApi.pRControllerUnMarkProcessedPaymentRequest(prDetail.id)

    toast.promise(unmarkProcessedPaymentRes, {
      pending: `Unmarking payment`,
      success: `Payment unmarked`,
      error: 'Failed to unmark payment',
    })

    unmarkProcessedPaymentRes.finally(() => {
      router.replace(router.asPath)
    })
  }

  const handleUpdatePayment = () => {
    const projectBudgetsModified = prDetail.projects

    let filteredActivities = null
    let parameter = prDetail.number.split('/')[0].toUpperCase()

    switch (parameter) {
      case 'APF':
        parameter = PRTypes.APF
        break
      case 'APR':
        parameter = PRTypes.APR
        break
      case 'APS':
        parameter = PRTypes.APS
        break
      case 'PR':
        parameter = PRTypes.PR
        break
      case 'TE':
        parameter = PRTypes.TE
        break

      default:
        break
    }

    if (parameter === PRTypes.APF) {
      filteredActivities = projectBudgetsModified
        .flatMap((project) =>
          project.activities
            .filter((activity) => activity.budgets.some((budget) => budget.id))
            .map((activity) => ({
              ...activity,
              budgets: activity.budgets.filter(
                (budget) =>
                  budget.vendor_category_information.name === 'Overseas Perdiem' ||
                  budget.vendor_category_information.name === 'Normal Perdiem' ||
                  budget.vendor_category_information.name === 'Remote Area Perdiem',
              ),
            })),
        )
        .filter((project) => project.budgets.length > 0)
    }
    if (parameter === PRTypes.TE) {
      filteredActivities = projectBudgetsModified.flatMap((project) =>
        project.activities
          .filter((activity) => activity.budgets.some((budget) => budget.id))
          .map((activity) => ({
            ...activity,
            budgets: activity.budgets.filter((budget) => budget.id),
          })),
      )
    }
    if (parameter === PRTypes.PR || parameter === PRTypes.APR) {
      filteredActivities = projectBudgetsModified.flatMap((project) =>
        project.activities
          .filter((activity) => activity.budgets.some((budget) => budget.id))
          .map((activity) => ({
            ...activity,
            budgets: activity.budgets.filter((budget) => budget.id),
          })),
      )
    }

    const getTypesOfBudget = filteredActivities.map((item) =>
      item.budgets.map((budget) => budget.vendor_category_information.vendor_type.name),
    )
    const getCategoriesOfBudget = filteredActivities.map((item) =>
      item.budgets.map((budget) => budget.vendor_category_information.name),
    )

    const flattenTypes = getTypesOfBudget.flat()
    const flattenCategories = getCategoriesOfBudget.flat()

    const sampleElement = flattenTypes[0]

    const isAllSameValueType = flattenTypes.every((element) => element === sampleElement)

    const perdiemCollections = flattenCategories.filter(
      (element) => element === 'Overseas Perdiem' || element === 'Normal Perdiem' || element === 'Remote Area Perdiem',
    )

    let projectWithChecked = null

    if (parameter === PRTypes.APF || parameter === PRTypes.TE) {
      projectWithChecked = projectBudgetsModified.find((item) =>
        item.activities.some((activity) => activity.budgets.some((budget) => budget.id)),
      )

      if (parameter === PRTypes.TE && perdiemCollections.length > 1) {
        setIsOpenModal((prev: ModalStatement) => ({
          ...prev,
          doublePerdiem: true,
        }))
        setLoadingButtonStatement((prev) => ({ ...prev, [parameter]: false }))
        return false
      }

      if (parameter === PRTypes.TE) {
        const flattenExistingTEBudget = projectWithChecked.activities
          .map((activity) =>
            activity.budgets.filter((budget) => budget.vendor_category_information.action_by === 'ACTION_BY_TRAVELLER'),
          )
          .flat()

        const totallyPaidStatements = flattenExistingTEBudget.map((budget) => budget.totally_paid)

        // Will show warning if all budget was paid
        if (!totallyPaidStatements.includes(false)) {
          toast.warning("Can't create travel expense, because all budget was paid", {
            icon: <AlertTriangleIcon className="h-5 w-5 stroke-warning-500" />,
            autoClose: 10000,
          })
          setLoadingButtonStatement((prev) => ({ ...prev, [parameter]: false }))
          return false
        }
      }
    }

    if (parameter === PRTypes.PR || parameter === PRTypes.APR) {
      projectWithChecked = projectBudgetsModified.find((item) =>
        item.activities.some((activity) => activity.budgets.some((budget) => budget.id)),
      )
      if (!isAllSameValueType) {
        setIsOpenModal((prev: ModalStatement) => ({
          ...prev,
          paymentRequest: true,
        }))
        setLoadingButtonStatement((prev) => ({ ...prev, [parameter]: false }))
        return false
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { activities, ...itemWithoutActivities } = projectWithChecked
    // return false

    handleRequisitionBudgetToPaymentRequest(filteredActivities)
    handleProjectToPaymentRequest(itemWithoutActivities)

    // return false

    switch (parameter) {
      case PRTypes.PR:
        handlePaymentRequestIdentifier('PR')
        router.push(
          `/dashboard/finance/payment-request/pr/${programDetail.id}/${prDetail.projects[0].id}/${rfDetail.id}?edit=${prDetail.id}`,
        )
        setLoadingButtonStatement((prev) => ({ ...prev, [parameter]: false }))
        break
      case PRTypes.APR:
        handlePaymentRequestIdentifier('APR')
        router.push(
          `/dashboard/finance/payment-request/apr/${programDetail.id}/${prDetail.projects[0].id}/${rfDetail.id}?edit=${prDetail.id}`,
        )
        setLoadingButtonStatement((prev) => ({ ...prev, [parameter]: false }))
        break
      case PRTypes.APF:
        const isPerdiemExist = filteredActivities.map((activity) =>
          activity.budgets.some(
            (budget) =>
              budget.vendor_category_information.name === 'Overseas Perdiem' ||
              budget.vendor_category_information.name === 'Normal Perdiem' ||
              budget.vendor_category_information.name === 'Remote Area Perdiem',
          ),
        )

        const isPerdiemExistValue = isPerdiemExist.some((item: boolean) => item === true)

        if (!isPerdiemExistValue) {
          toast.warning("Perdiem category not found, Can't create advance perdiem fee without it")
          return false
        }

        handlePaymentRequestIdentifier('APF')
        router.push(
          `/dashboard/finance/payment-request/apf/${programDetail.id}/${prDetail.projects[0].id}/${rfDetail.id}?edit=${prDetail.id}`,
        )
        setLoadingButtonStatement((prev) => ({ ...prev, [parameter]: false }))
        break
      case PRTypes.TE:
        handlePaymentRequestIdentifier('TE')
        router.push(
          `/dashboard/finance/payment-request/te/${programDetail.id}/${prDetail.projects[0].id}/${rfDetail.id}?edit=${prDetail.id}`,
        )
        setLoadingButtonStatement((prev) => ({ ...prev, [parameter]: false }))
        break
      default:
        break
    }
  }

  const deleteReportDocumentsFile = async (filename: string) => {
    setValuePaymentReport('report_documents', undefined)
    setProofOfPayment((prev) => prev.filter((item) => item.path !== filename))
  }

  useEffect(() => {
    const exec = async () => {
      if (prDetail.vendor_id) {
        const vendorRes = await vendorExternalApi.vendorControllerGetVendorDetail(prDetail.vendor_id)
        const vendorResult = vendorRes.data.data
        setVendorDetail(vendorResult)
      }
    }
    exec()

    if (prDetail.attachments) {
      setAttachments(JSON.parse(prDetail.attachments as unknown as string))
    }
  }, [prDetail])

  useEffect(() => {
    if (prDetail) {
      const passPhotoEmployee = prDetail?.requested_by.employee_pass_photo
      const passPhotoFinanceTeamPre = prDetail?.finance_checking_process_by?.employee_pass_photo
      const passPhotoFinanceTeamPost = prDetail?.processed_by?.employee_pass_photo

      getOpenUrl(passPhotoEmployee[0].split('/')[0] as BucketsUnion, passPhotoEmployee[0].split('/')[1], 3600 * 24)
        .then((file) => {
          setRequestedByAvatar(file.url)
        })
        .catch((err) => console.error(err))

      if (passPhotoFinanceTeamPre) {
        getOpenUrl(
          passPhotoFinanceTeamPre[0].split('/')[0] as BucketsUnion,
          passPhotoFinanceTeamPre[0].split('/')[1],
          3600 * 24,
        )
          .then((file) => {
            setFinanceTeamPreAvatar(file.url)
          })
          .catch((err) => console.error(err))
      }

      if (passPhotoFinanceTeamPost) {
        getOpenUrl(
          passPhotoFinanceTeamPost[0].split('/')[0] as BucketsUnion,
          passPhotoFinanceTeamPost[0].split('/')[1],
          3600 * 24,
        )
          .then((file) => {
            setFinanceTeamPostAvatar(file.url)
          })
          .catch((err) => console.error(err))
      }
    }

    if (programDetail) {
      getOpenUrl(
        programDetail?.program_manager?.pass_photo_path?.[0]?.split('/')[0] as BucketsUnion,
        programDetail?.program_manager?.pass_photo_path?.[0]?.split('/')[1],
        3600 * 24,
      )
        .then((file) => {
          setProgramManagerAvatar(file.url)
        })
        .catch((err) => console.error(err))
    }
  }, [prDetail, programDetail])

  useEffect(() => {
    const localVendorTypes = []
    prDetail.projects.map((project) =>
      project.activities.map((activity) =>
        activity.budgets.map((budget) => {
          localVendorTypes.push(budget.vendor_category_information.name)
        }),
      ),
    )
    setVendorTypes([...new Set(localVendorTypes)])
  }, [prDetail])

  useEffect(() => {
    const tableContainers = document.querySelectorAll('.table-container')

    tableContainers.forEach((container) => {
      const topScrollbar = container.querySelector('.top-scrollbar')
      const tableWrapper = container.querySelector('.table-wrapper')

      if (!topScrollbar && !tableWrapper) return

      // Create a dummy div to simulate scrollbar content
      const timeoutTopBar = setTimeout(() => {
        const scrollbarContent = document.createElement('div')
        scrollbarContent.style.width = `${tableWrapper.scrollWidth}px`
        scrollbarContent.style.height = '1px'
        topScrollbar.appendChild(scrollbarContent)
      }, 100)

      // Synchronize scroll positions
      const handleTopScroll = () => {
        tableWrapper.scrollLeft = topScrollbar.scrollLeft
      }
      const handleTableScroll = () => {
        topScrollbar.scrollLeft = tableWrapper.scrollLeft
      }

      topScrollbar.addEventListener('scroll', handleTopScroll)
      tableWrapper.addEventListener('scroll', handleTableScroll)

      // Cleanup event listeners on unmount
      return () => {
        topScrollbar.removeEventListener('scroll', handleTopScroll)
        tableWrapper.removeEventListener('scroll', handleTableScroll)
        clearTimeout(timeoutTopBar)
      }
    })
  }, [prDetail, userLoggedinInformation])

  if (!userLoggedinInformation) {
    return <></>
  }

  return (
    <>
      <NextSeo
        title={`APF - ${prDetail.description}`}
        canonical={`${MAIN_URL_FE}dashboard/finance/advance-perdiem-fee/${router.query.id}`}
      />
      <Dashboard
        breadcrumbLists={[
          { title: 'Finance', url: breadcrumbUrl },
          {
            title: 'Advance Pediem Fee',
            url: breadcrumbUrl,
          },
          {
            title: `${prDetail.number.toUpperCase().replace(/\s/g, '')}`,
            url: '',
          },
        ]}
      >
        <PaymentDiscussionLauncher paymentRequestId={prDetail.id} />
        <div
          className="sim-modern-forms sim-modern-forms-payment"
          data-sim-print-ready={
            prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED &&
            prDetail.program_manager_approval === PRApprovalStatus.APPROVED &&
            Boolean(prDetail.processed_by) &&
            Boolean(prDetail.paid_at)
              ? 'true'
              : 'false'
          }
        >
          <div className="mb-1 flex flex-col items-start justify-between gap-4 border-b border-b-gray-200 px-7 py-5 sm:flex-row sm:items-center sm:gap-2 xl:px-10">
            <div className="flex-1">
              <h1 className="text-2xl font-semibold text-gray-900">Advance Perdiem Fee</h1>
              <p
                className={cn(
                  'text-sm font-medium text-gray-400',
                  prDetail.program_manager_approval === PRApprovalStatus.PENDING ? 'mt-1' : '',
                )}
              >
                {(prDetail.finance_checking_process_status === null ||
                  prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKING ||
                  prDetail.finance_checking_process_status === PRFinanceCheckingStatus.REVISION) &&
                prDetail.program_manager_approval === PRApprovalStatus.PENDING
                  ? 'Please check this finance request before we proceed to approval stage'
                  : null}

                {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED &&
                prDetail.program_manager_approval === PRApprovalStatus.PENDING
                  ? programDetail?.program_ownership_type === 'INTERNAL'
                    ? 'Please wait the Previous Approval (General Manager) to approve the request first.'
                    : 'Please wait the Previous Approval (Project Manager) to approve the request first.'
                  : null}

                {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED &&
                prDetail.program_manager_approval === PRApprovalStatus.REJECTED
                  ? programDetail?.program_ownership_type === 'INTERNAL'
                    ? 'Rejected by General Manager. Please review the advance perdiem fee.'
                    : 'Rejected by project manager. Please review the advance perdiem fee.'
                  : null}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {userLoggedinInformation?.role?.includes(RoleDefinition.SUPERADMIN) ? (
                <Button
                  type="button"
                  btnType="normal"
                  size="sm"
                  color="error-secondary"
                  btnFormat="rectangle"
                  onClick={openDeleteConfirmationModal}
                >
                  <Trash01Icon className="h-5 w-5 stroke-error-700" />
                  Delete Payment
                </Button>
              ) : null}

              <Button
                type="button"
                btnType="normal"
                size="sm"
                color="secondary-gray"
                onClick={openViewLogActivityDrawer}
              >
                View Log Activity
              </Button>

              {userLoggedinInformation.employee_id === prDetail.requested_by.id &&
              prDetail.finance_checking_process_status === PRFinanceCheckingStatus.REVISION ? (
                <div className="ml-auto inline-flex items-center gap-3">
                  <Button
                    type="button"
                    btnType="normal"
                    size="sm"
                    color="secondary"
                    onClick={handleUpdatePayment}
                    isLoading={loadingButtonStatement.editPayment}
                  >
                    Edit Advance Perdiem Fee
                  </Button>
                </div>
              ) : null}

              <ProgramRoleAccessControlProvider
                programId={prDetail.program_id}
                task={programTasks.APPROVAL_PR_GLOBALLY}
                action={accessActionType.UPDATE}
                replaceWith={<></>}
              >
                {/* Show this item if user is PM and finance status checker should be checked */}
                {programDetail?.program_manager.id === userLoggedinInformation.employee_id &&
                prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED ? (
                  <div className={cn(!buttonHidden ? 'ml-auto inline-flex items-center gap-3' : 'hidden')}>
                    {!buttonHidden ? (
                      <Button
                        type="button"
                        btnType="normal"
                        size="sm"
                        color="secondary-gray"
                        onClick={() => {
                          router.back()
                        }}
                      >
                        Cancel
                      </Button>
                    ) : null}
                    {!buttonHidden ? (
                      <Button
                        disabled={buttonDisabled ? true : false}
                        type="button"
                        btnType="normal"
                        size="sm"
                        color="error-secondary"
                        onClick={openRejectPayment}
                      >
                        Reject Request
                        <XCloseIcon
                          className={cn('h-5 w-5', buttonDisabled ? 'stroke-error-300' : 'stroke-error-700')}
                        />
                      </Button>
                    ) : null}

                    {!buttonHidden ? (
                      <Button
                        disabled={buttonDisabled ? true : false}
                        type="submit"
                        btnType="normal"
                        size="sm"
                        color="primary"
                        onClick={() => approvePaymentDetail(PRApprovalStatus.APPROVED)}
                      >
                        Approve Request
                        <PlusIcon className="h-5 w-5 stroke-white" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </ProgramRoleAccessControlProvider>

              {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED &&
              prDetail.program_manager_approval === PRApprovalStatus.APPROVED ? (
                <>
                  {!prDetail.paid_at ? (
                    <ProgramRoleAccessControlProvider
                      programId={prDetail.program_id}
                      task={programTasks.MARK_PAYMENT}
                      action={accessActionType.UPDATE}
                      replaceWith={<></>}
                    >
                      <div className="inline-flex items-center gap-3">
                        {isHeadOfFinance ? (
                          <Button
                            type="button"
                            btnType="normal"
                            size="sm"
                            variant="error-secondary"
                            onClick={openRejectPayment}
                          >
                            {/* By HoF */}
                            Reject Request
                            <XCloseIcon className="h-5 w-5 stroke-error-700" />
                          </Button>
                        ) : null}

                        {prDetail?.processed_by?.id ? (
                          <>
                            {prDetail.processed_by.id === userLoggedinInformation?.employee_id ? (
                              <>
                                <Button
                                  type="button"
                                  btnType="normal"
                                  size="sm"
                                  color="secondary-gray"
                                  onClick={unmarkProcessedPayment}
                                  isLoading={loadingButtonStatement.unmarkProcessedToFinanceProcess}
                                >
                                  <XCloseIcon className="h-5 w-5 stroke-gray-700" />
                                  Unmark this Process
                                </Button>
                                <Button
                                  type="button"
                                  btnType="normal"
                                  size="sm"
                                  color="secondary-gray"
                                  onClick={openFormFinanceProcessAttachmentDrawer}
                                >
                                  Upload Finance Process Attachment
                                </Button>
                              </>
                            ) : null}
                          </>
                        ) : (
                          <Button
                            type="submit"
                            btnType="normal"
                            size="sm"
                            color="primary"
                            onClick={markProcessedPayment}
                            isLoading={loadingButtonStatement.markProcessedToFinanceProcess}
                          >
                            <CheckAquareBrokenIcon className="h-5 w-5 stroke-white" />
                            Mark as Proceed
                          </Button>
                        )}
                      </div>
                    </ProgramRoleAccessControlProvider>
                  ) : null}
                </>
              ) : (
                <ProgramRoleAccessControlProvider
                  programId={prDetail.program_id}
                  task={programTasks.CHECK_PAYMENT}
                  action={accessActionType.CREATE}
                >
                  <div className="inline-flex items-center gap-3">
                    {prDetail.finance_checking_process_status === null ? (
                      <>
                        <Button
                          type="button"
                          btnType="normal"
                          size="sm"
                          color="secondary-gray"
                          onClick={() => {
                            router.back()
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          btnType="normal"
                          size="sm"
                          color="primary"
                          onClick={() => handleFinanceCheckingStatus(PRFinanceCheckingStatus.CHECKING)}
                        >
                          Mark this as “Ongoing Check”
                          <PlusIcon className="h-5 w-5 stroke-white" />
                        </Button>
                      </>
                    ) : (
                      <>
                        {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKING ? (
                          <>
                            {!buttonHidden ? (
                              <Button
                                type="button"
                                btnType="normal"
                                size="sm"
                                color="secondary-gray"
                                onClick={() => {
                                  router.back()
                                }}
                              >
                                Cancel
                              </Button>
                            ) : null}
                            {!buttonHidden ? (
                              <Button
                                disabled={buttonDisabled ? true : false}
                                type="button"
                                btnType="normal"
                                size="sm"
                                color="secondary-gray"
                                onClick={unmarkCheckingPaymentHandler}
                                isLoading={loadingButtonStatement.unmarkCheckingPayment}
                              >
                                Unmark Checking Payment
                              </Button>
                            ) : null}
                            {!buttonHidden ? (
                              <Button
                                disabled={buttonDisabled ? true : false}
                                type="button"
                                btnType="normal"
                                size="sm"
                                color="error-secondary"
                                onClick={openRejectPayment}
                              >
                                Reject Request
                                <XCloseIcon
                                  className={cn('h-5 w-5', buttonDisabled ? 'stroke-error-300' : 'stroke-error-700')}
                                />
                              </Button>
                            ) : null}
                            {!buttonHidden ? (
                              <Button
                                disabled={buttonDisabled ? true : false}
                                type="submit"
                                btnType="normal"
                                size="sm"
                                color="primary"
                                onClick={() => handleFinanceCheckingStatus(PRFinanceCheckingStatus.CHECKED)}
                              >
                                Approve Request
                                <PlusIcon className="h-5 w-5 stroke-white" />
                              </Button>
                            ) : null}
                          </>
                        ) : (
                          <Button type="button" btnType="normal" size="sm" color="primary" disabled>
                            <CheckAquareBrokenIcon className="h-5 w-5 stroke-white" />
                            Mark as Proceed
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </ProgramRoleAccessControlProvider>
              )}
              {prDetail.paid_at ? (
                <Button
                  type="button"
                  btnType="normal"
                  size="sm"
                  color="secondary-gray"
                  onClick={openDetailFinanceProcessAttachmentDrawer}
                  className="ml-auto"
                >
                  <FileSearch02Icon className="h-5 w-5 stroke-gray-700" />
                  View Finance Process Attachment
                </Button>
              ) : null}
              {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED &&
              prDetail.program_manager_approval === PRApprovalStatus.APPROVED &&
              prDetail.paid_at &&
              prDetail.requested_by.id === userLoggedinInformation.employee_id ? (
                <ProgramRoleAccessControlProvider
                  programId={prDetail.program_id}
                  task={programTasks.CREATE_APF_AT}
                  action={accessActionType.CREATE}
                  isTraveller={prDetail.requested_by.id === userLoggedinInformation?.employee_id}
                  replaceWith={<></>}
                >
                  <Button
                    type="button"
                    btnType="normal"
                    size="sm"
                    color="primary"
                    onClick={handleCreateTravelExpenses}
                    isLoading={loadingButtonStatement.createTravelExpense}
                  >
                    Create Travel Expenses
                  </Button>
                </ProgramRoleAccessControlProvider>
              ) : null}
            </div>
          </div>
          <div className="p-7 xl:p-10">
            <div className="grid grid-cols-3 gap-5 border-b border-b-gray-200 py-6">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-gray-500">Project</p>
                  <Link href={`/dashboard/project/${programDetail.id}`}>
                    <LinkExternal02Icon className="h-3 w-3 stroke-gray-500" />
                  </Link>
                </div>
                <div className="inline-flex items-center gap-2">
                  <p className="text-xl font-semibold text-gray-900">{programDetail.program_name}</p>
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-bold text-gray-500">Partner</p>
                <div className="inline-flex items-center gap-2">
                  <p className="text-xl font-semibold text-gray-900">{programDetail.partner.name}</p>
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-bold text-gray-500">Activity Name</p>
                <div className="inline-flex items-center gap-2">
                  <p className="text-xl font-semibold text-gray-900">{prDetail.description}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-5 border-b border-b-gray-200 py-6">
              <div className="flex grow flex-col gap-6">
                <div>
                  <p className="mb-2 text-xs font-bold text-gray-500">Requisition Form</p>
                  <div className="inline-flex items-center gap-2">
                    <p className="text-lg font-semibold uppercase text-gray-900">{rfDetail.number}</p>
                    <Link
                      href={`/dashboard/procurement/${programDetail.id}/detail/${prDetail.projects[0].id}/${prDetail.rf_id}`}
                    >
                      <LinkExternal02Icon className="h-5 w-5 stroke-gray-500" />
                    </Link>
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-xs font-bold text-gray-500">Finance Request Code</p>
                  <div className="inline-flex items-center gap-2">
                    <p className="text-lg font-semibold uppercase text-gray-900">
                      {prDetail.number.replace(/\s/g, '')}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex grow flex-col gap-6">
                <div>
                  <p className="mb-2 text-xs font-bold text-gray-500">Vendor Type</p>
                  <p className="text-xl font-semibold text-gray-900">
                    {prDetail.projects[0].activities[0].budgets[0].vendor_category_information.vendor_type.name}
                  </p>
                </div>
                <div>
                  <p className="mb-2 block text-xs font-bold text-gray-500">Vendor Category</p>
                  <div className="inline-flex flex-wrap items-center gap-2">
                    {vendorTypes.map((vendorType) => (
                      <span
                        key={snakeCase(vendorType)}
                        className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-700 mix-blend-multiply"
                      >
                        {vendorType}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex grow flex-col gap-6">
                <div>
                  <label htmlFor="deadline" className="mb-2 block text-xs font-bold text-gray-500">
                    Advance Perdiem Fee Date
                  </label>
                  <p className="text-xl font-semibold tracking-tight text-gray-900">
                    {dayjs(prDetail.expected_payment_date).format('ddd, DD MMM YYYY')}
                  </p>
                </div>
                <div>
                  <label htmlFor="deadline" className="mb-2 block text-xs font-bold text-gray-500">
                    Estimated Travel Done
                  </label>
                  <p className="text-xl font-semibold tracking-tight text-gray-900">
                    {dayjs(prDetail.travel_end_date_estimation).format('ddd, DD MMM YYYY')}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-5 border-b border-b-gray-200 py-6">
              <div>
                <p className="mb-2 text-xs font-bold text-gray-500">Total Advance Perdiem Fee</p>

                <p className="text-4xl font-semibold text-gray-900">
                  {formatCurrency('IDR' as unknown as CurrencyUnion, calculateTotalAdvancePaymentRequest(prDetail))}
                </p>
              </div>
              <div className="col-span-2 grid grid-cols-2 gap-5">
                <div>
                  <p className="mb-2 text-xs font-bold text-gray-500">Requester Bank Information</p>
                  <Button
                    type="button"
                    btnType="normal"
                    size="sm"
                    color="secondary-gray"
                    className="inline-flex w-full justify-center gap-2"
                    onClick={openBankInformationDrawer}
                  >
                    <FileSearch02Icon className="h-5 w-5 stroke-white" />
                    View Requester Bank Information
                  </Button>
                </div>
                {userLoggedinInformation?.role?.includes(RoleDefinition.FINANCE_TEAM) && prDetail.paid_at ? (
                  <div>
                    <p className="mb-2 text-xs font-bold text-gray-500">Finance Process Attachment</p>
                    <Button
                      type="button"
                      btnType="normal"
                      size="sm"
                      color="secondary-gray"
                      className="inline-flex w-full justify-center gap-2"
                      onClick={openDetailFinanceProcessAttachmentDrawer}
                    >
                      <FileSearch02Icon className="h-5 w-5 stroke-gray-700" />
                      View Finance Process Attachment
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="grid grid-cols-4 gap-5 border-b border-b-gray-200 py-6">
              <div>
                <p className="mb-2 text-xs font-bold text-gray-500">Requested by</p>
                <div className="mb-4 flex items-center gap-2.5">
                  <Image
                    src={requestedByAvatar}
                    width={32}
                    height={24}
                    alt={requestedByAvatar}
                    className="h-6 w-8 shrink-0 rounded-[200px] object-cover"
                  />
                  <p className="font-semibold text-gray-700">{prDetail.requested_by.name}</p>
                </div>

                <Badge
                  id="requested-by-status"
                  size="sm"
                  color={
                    {
                      approved: 'success',
                      pending: 'success',
                      revision: 'warning',
                      rejected: 'error',
                    }[
                      prDetail.finance_checking_process_status ||
                        prDetail.program_manager_approval ||
                        prDetail.finance_checking_process_status
                    ] || 'success'
                  }
                  icon="circle"
                >
                  {{
                    approved: 'Submitted',
                    pending: 'Submitted',
                    rejected: 'Rejected',
                    revision: 'Notified to revise',
                  }[
                    prDetail.finance_checking_process_status ||
                      prDetail.program_manager_approval ||
                      prDetail.finance_checking_process_status
                  ] || 'Submitted'}
                </Badge>
                <p className="mt-2 text-xs text-gray-600">
                  {dayjs(prDetail?.requested_at && (prDetail.requested_at as unknown as string))
                    .utc()
                    .local()
                    .format('dddd, DD MMMM YYYY (HH:mm)')}
                </p>
              </div>
              <FinanceCheckerSection prDetail={prDetail} financeTeamPreAvatar={financeTeamPreAvatar} />
              <div>
                <p className="mb-2 text-xs font-bold text-gray-500">
                  {programDetail?.program_ownership_type === 'INTERNAL' ? 'General Manager' : 'Project Manager'}
                </p>
                <div className="mb-4 flex items-center gap-2.5">
                  <Image
                    src={programManagerAvatar}
                    width={32}
                    height={24}
                    alt={programManagerAvatar}
                    className="h-6 w-8 shrink-0 rounded-[200px] object-cover"
                  />
                  <p className="font-semibold text-gray-700">{programDetail?.program_manager?.full_name || null}</p>
                </div>
                <Badge
                  id="program-manager-status"
                  className="capitalize"
                  size="sm"
                  color={
                    {
                      approved: 'success',
                      pending: 'warning',
                      rejected: 'error',
                    }[prDetail.program_manager_approval] || 'blue'
                  }
                  icon="circle"
                >
                  {prDetail.program_manager_approval === PRApprovalStatus.PENDING &&
                  prDetail.finance_checking_process_status === null ? (
                    'Waiting Checking Process Done'
                  ) : (
                    <>
                      {{
                        approved: PRApprovalStatus.APPROVED,
                        pending: 'Pending Approval',
                        rejected: 'Rejected',
                      }[prDetail.program_manager_approval] || 'No Status'}
                    </>
                  )}
                </Badge>
                <p className="mt-2 text-xs text-gray-600">
                  {prDetail?.program_manager_approval !== PRApprovalStatus.PENDING &&
                    prDetail?.program_manager_approval_at &&
                    dayjs(prDetail.program_manager_approval_at as unknown as string)
                      .utc()
                      .local()
                      .format('dddd, DD MMMM YYYY (HH:mm)')}
                </p>
              </div>
              <FinanceTeamProcessComponent prDetail={prDetail} financeTeamPostAvatar={financeTeamPostAvatar} />
            </div>

            <div className="mt-5">
              <div className="flex w-full flex-col">
                {prDetail.projects.map((project) =>
                  project.activities.map((activity) => (
                    <div className="border-b border-b-gray-200 py-0" key={activity.id}>
                      <div className="flex w-full items-center gap-4 py-6">
                        <span className="rounded bg-gray-100 px-8 py-0.5 font-semibold leading-6 text-gray-900">
                          {activity.code}
                        </span>
                        <div className="flex grow flex-wrap">
                          <p className="text-left font-semibold text-gray-900">{activity.description}</p>
                        </div>
                        <div className="inline-flex w-60 items-center justify-between gap-3 pl-3 pr-6">
                          <p className="font-extrabold text-gray-600">Rp</p>
                          <div className="w-40 text-right">
                            <p className="font-extrabold text-gray-600">
                              {formatCurrency('IDR', calculateUnitCostPerActivity(activity), true)}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="table-container">
                        <div className="top-scrollbar h-3 overflow-x-auto overflow-y-hidden scrollbar-thin scrollbar-track-gray-50 scrollbar-thumb-gray-300/50"></div>
                        <div className="table-wrapper overflow-x-auto scrollbar-thin scrollbar-track-gray-50 scrollbar-thumb-gray-300/50">
                          {activity.budgets.length > 0 && (
                            <div className="table-selection w-full min-w-fit table-fixed text-gray-600">
                              <div className="border-y border-y-gray-200 bg-gray-50">
                                <div className="flex items-center">
                                  <div className="w-32 px-4 py-3.5 pl-6 text-left text-xs font-medium text-gray-600">
                                    No
                                  </div>
                                  <div className="w-52 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                    Description
                                  </div>
                                  <div className="w-24 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                    Qty
                                  </div>
                                  <div className="w-28 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                    Unit
                                  </div>
                                  <div className="w-24 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                    Pckg Qty
                                  </div>
                                  <div className="w-28 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                    Pckg Unit
                                  </div>
                                  <div className="w-48 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                    Unit Cost
                                  </div>
                                  <div className="w-48 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                    Advance Perdiem Fee
                                  </div>
                                  {prDetail.program_manager_approval !== PRApprovalStatus.APPROVED ? (
                                    <div className="w-48 bg-gray-50 px-4 py-3.5 text-left text-xs font-medium text-gray-600">
                                      Remaining Budget
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                              <div className="divide-y divide-gray-200 text-sm">
                                {activity.budgets?.map((budget) => (
                                  <div className="flex items-center" key={budget.code}>
                                    <div className="w-32 p-4 pl-6">{budget.code.replace(/\.(\d+)$/, '-$1')}</div>
                                    <div className="w-52 p-4">{budget.description}</div>
                                    <div className="w-24 p-4">{budget.qty}</div>
                                    <div className="w-28 p-4 lowercase">{budget.unit}</div>
                                    <div className="w-24 p-4">{budget.pkg_qty}</div>
                                    <div className="w-28 p-4 lowercase">{budget.pkg_unit}</div>
                                    <div className="w-48 p-4">
                                      <div className="flex items-center justify-between gap-3">
                                        <p className="text-gray-500">Rp</p>
                                        <p>{formatCurrency('IDR', budget.unit_cost_value, true)}</p>
                                      </div>
                                    </div>
                                    <div className="w-48 p-4">
                                      <div className="flex items-center justify-between gap-3">
                                        <p>Rp</p>
                                        <p>{formatCurrency('IDR', budget.advance_payment_total, true)}</p>
                                      </div>
                                    </div>
                                    {prDetail.program_manager_approval !== PRApprovalStatus.APPROVED ? (
                                      <div className="w-48 bg-white p-4">
                                        <div className="flex items-center justify-between gap-3">
                                          <p>Rp</p>
                                          <p>
                                            {formatCurrency('IDR', budget.additional_data['remaining_budget'], true)}
                                          </p>
                                        </div>
                                      </div>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )),
                )}
              </div>
            </div>
          </div>
        </div>
      </Dashboard>

      {/* Form Finance Process Attachment */}
      <form onSubmit={handleSubmitPaymentReport(submitReport, errorSubmitReport)}>
        <Drawer
          isOpen={formFinanceProcessAttachmentDrawer}
          setIsOpen={setFormFinanceProcessAttachmentDrawer}
          title="Finance Process Attachment"
          description="Advance Perdiem Fee"
          icon={<FileSearch02Icon className="h-5 w-5 stroke-primary-600" />}
          drawerWidth="w-[28rem]"
          footerButton={[
            <>
              <Button
                type="button"
                btnType="normal"
                color="secondary-gray"
                size="md"
                onClick={closeFormFinanceProcessAttachmentDrawer}
              >
                Back
              </Button>
              <Button
                type="submit"
                btnType="normal"
                color="primary"
                size="md"
                isLoading={loadingButtonStatement.submitReport}
              >
                Submit
              </Button>
            </>,
          ]}
        >
          <div className="flex flex-col gap-6">
            <SwitchableUploadField
              name="report_documents"
              label="Transfer Receipt"
              fieldKey="report_documents"
              control={controlPaymentReport}
              errors={errorsPaymentReport}
              setValue={setValuePaymentReport}
              isLinkMode={switchTogglableButton.proof_of_payment_doc}
              onToggle={() => {
                setSwitchTogglableButton((prev) => ({
                  ...prev,
                  proof_of_payment_doc: !prev.proof_of_payment_doc,
                }))
                setProofOfPayment([])
              }}
              bucketName={BucketsEnum.pr_attachment}
              uploadProgress={tempProgressUpload}
              uploadedFiles={proofOfPayment}
              setUploadedFiles={setProofOfPayment}
              deleteFilePath={deleteReportDocumentsFile}
              maxFiles={1}
              informationText="IMAGE or DOCUMENTS (max. 5MB)"
              existingFilePath={null}
              handleDeleteExistingFile={() => {}}
              isEditMode={false}
              isRequired={true}
            />
            {prDetail.number.split('/')[0].toUpperCase() === 'TE' ? (
              <div>
                <p className="mb-2 flex items-center gap-2 text-xs font-bold text-gray-500">Travel Expenses State</p>
                <p className="text-xl font-semibold tracking-tight text-gray-900">Finance transfer to Traveler</p>
              </div>
            ) : null}
            <div>
              <label htmlFor="deadline" className="mb-2 block text-xs font-bold text-gray-500">
                Payment Date
              </label>
              <Controller
                control={controlPaymentReport}
                name="payment_date"
                rules={{ required: 'Payment date is required field' }}
                render={({ field: { onChange }, fieldState: { invalid } }) => (
                  <>
                    <DatePickerCalendar
                      id="payment_date"
                      size="sm"
                      dateFormat="eee, dd MMM yyyy"
                      selected={spendingDeadline}
                      onChange={(date: Date) => {
                        setSpendingDeadline(date)
                        onChange(date)
                      }}
                      error={invalid}
                    />
                    {errorsPaymentReport.payment_date && (
                      <span className="input-hint-text error">{errorsPaymentReport.payment_date?.message}</span>
                    )}
                  </>
                )}
              />
            </div>
          </div>
        </Drawer>
      </form>

      {/* Additional Attachment */}
      <Drawer
        isOpen={additionalAttachmentDrawer}
        setIsOpen={setAdditionalAttachmentDrawer}
        title="Additional Attachments"
        description="Advance Perdiem Fee"
        icon={<FileSearch02Icon className="h-5 w-5 stroke-primary-600" />}
        drawerWidth="w-[28rem]"
        footerButton={[
          <>
            <Button
              type="button"
              btnType="normal"
              color="secondary-gray"
              size="md"
              onClick={closeAdditionalAttachmentDrawer}
            >
              Cancel
            </Button>
          </>,
          <>
            <Button type="button" btnType="normal" color="primary" size="md" onClick={closeAdditionalAttachmentDrawer}>
              Save
            </Button>
          </>,
        ]}
      >
        <div className="flex flex-col gap-6">
          <div>
            {attachments?.find((attachment) => attachment.key === 'invoice') ? (
              <>
                <p className="input-label">Invoice</p>
                {attachments
                  .find((attachment) => attachment.key === 'invoice')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'receipt') ? (
              <>
                <p className="input-label">Receipt (Kuitansi / Bukti Pembayaran)</p>
                {attachments
                  .find((attachment) => attachment.key === 'receipt')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div className="h-px w-full bg-gray-200"></div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'offering_letter') ? (
              <>
                <p className="input-label">Surat Penawaran</p>
                {attachments
                  .find((attachment) => attachment.key === 'offering_letter')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'invitation') ? (
              <>
                <p className="input-label">Undangan</p>
                {attachments
                  .find((attachment) => attachment.key === 'invitation')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'tor') ? (
              <>
                <p className="input-label">Term of References (ToR)</p>
                {attachments
                  .find((attachment) => attachment.key === 'tor')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'contract') ? (
              <>
                <p className="input-label">Contract</p>
                {attachments
                  .find((attachment) => attachment.key === 'contract')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'spk') ? (
              <>
                <p className="input-label">SPK</p>
                {attachments
                  .find((attachment) => attachment.key === 'spk')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'bidding_doc') ? (
              <>
                <p className="input-label">Dokumen Bidding</p>
                {attachments
                  .find((attachment) => attachment.key === 'bidding_doc')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div className="h-px w-full bg-gray-200"></div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'timesheet') ? (
              <>
                <p className="input-label">Timesheet</p>
                {attachments
                  .find((attachment) => attachment.key === 'timesheet')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'work_result') ? (
              <>
                <p className="input-label">Hasil Kerja</p>
                {attachments
                  .find((attachment) => attachment.key === 'work_result')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'news_proof_handover') ? (
              <>
                <p className="input-label">Bukti Serah Terima / Berita Acara</p>
                {attachments
                  .find((attachment) => attachment.key === 'news_proof_handover')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'presentation_materials') ? (
              <>
                <p className="input-label">Materi Presentasi</p>
                {attachments
                  .find((attachment) => attachment.key === 'presentation_materials')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'event_report') ? (
              <>
                <p className="input-label">Event Report (AAR)</p>
                {attachments
                  .find((attachment) => attachment.key === 'event_report')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
          <div>
            {attachments?.find((attachment) => attachment.key === 'attendees') ? (
              <>
                <p className="input-label">Daftar Hadir</p>
                {attachments
                  .find((attachment) => attachment.key === 'attendees')
                  .file_path.map((file: any, index: number) => (
                    <div key={index}>
                      <FilePreview fileName={file} />
                    </div>
                  ))}
              </>
            ) : null}
          </div>
        </div>
      </Drawer>

      {/* Vendor Information */}
      <Drawer
        isOpen={vendorInformationDrawer}
        setIsOpen={setVendorInformationDrawer}
        title="Vendor Information"
        description={`(${prDetail.number.toUpperCase()})`}
        icon={<FileSearch02Icon className="h-5 w-5 stroke-primary-600" />}
        drawerWidth="w-[28rem]"
        footerButton={[
          <>
            <Button
              type="button"
              btnType="normal"
              color="secondary-gray"
              size="md"
              onClick={closeVendorInformationDrawer}
            >
              Back
            </Button>
          </>,
        ]}
      >
        <div className="flex flex-col gap-6">
          <div>
            <label className="input-label">Vendor Name</label>
            <div className="flex items-center gap-2">
              <p className="text-lg font-semibold text-gray-900">{vendorDetail?.vendor_information['name']}</p>
              <Link href={`/dashboard/external/vendor-adm/${vendorDetail?.id}`}>
                <LinkExternal02Icon className="h-5 w-5 stroke-gray-500" />
              </Link>
            </div>
          </div>
          <div className="h-px w-full bg-gray-200"></div>
          {vendorDetail?.vendor_information['npwp_path'] ? (
            <div>
              <label className="input-label">NPWP</label>
              {vendorDetail?.vendor_information['npwp_path'].map((file: any, index: number) => (
                <div key={index}>
                  <FilePreview fileName={file} />
                </div>
              ))}
            </div>
          ) : null}
          {vendorDetail?.vendor_information['identity_path'] ? (
            <div>
              <label className="input-label">Nationality Card</label>
              {vendorDetail?.vendor_information['identity_path'].map((file: any, index: number) => (
                <div key={index}>
                  <FilePreview fileName={file} />
                </div>
              ))}
            </div>
          ) : null}
          {vendorDetail?.vendor_information['driving_license_path'] ? (
            <div>
              <label className="input-label">Surat Izin Mengemudi (SIM)</label>
              {vendorDetail?.vendor_information['driving_license_path'].map((file: any, index: number) => (
                <div key={index}>
                  <FilePreview fileName={file} />
                </div>
              ))}
            </div>
          ) : null}
          {vendorDetail?.vendor_information['vechile_registration_path'] ? (
            <div>
              <label className="input-label">Surat Tanda Nomor Kendaraan (STNK)</label>
              {vendorDetail?.vendor_information['vechile_registration_path'].map((file: any, index: number) => (
                <div key={index}>
                  <FilePreview fileName={file} />
                </div>
              ))}
            </div>
          ) : null}
          {vendorDetail?.vendor_information['cv_path'] ? (
            <div>
              <label className="input-label">Curriculum Vitae (CV)</label>
              {vendorDetail?.vendor_information['cv_path'].map((file: any, index: number) => (
                <div key={index}>
                  <FilePreview fileName={file} />
                </div>
              ))}
            </div>
          ) : null}
          {vendorDetail?.vendor_information['cod_path'] ? (
            <div>
              <label className="input-label">Certificate of Domicile (CoD)</label>
              {vendorDetail?.vendor_information['cod_path'].map((file: any, index: number) => (
                <div key={index}>
                  <FilePreview fileName={file} />
                </div>
              ))}
            </div>
          ) : null}

          <div className="h-px w-full bg-gray-200"></div>
          {vendorDetail?.vendor_information['other_path'] ? (
            <div>
              <label className="input-label">Additional Documents</label>
              <div className="flex flex-col gap-6">
                {vendorDetail?.vendor_information['other_path'].map((file: any, index: number) => (
                  <div key={index}>
                    <FilePreview fileName={file} />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Drawer>

      {/* Bank Account */}
      <Drawer
        isOpen={bankAccountDrawer}
        setIsOpen={setBankAccountDrawer}
        title="Bank Account"
        description={`(${prDetail.number.toUpperCase()})`}
        icon={<FileSearch02Icon className="h-5 w-5 stroke-primary-600" />}
        drawerWidth="w-[28rem]"
        footerButton={[
          <>
            <Button
              type="button"
              btnType="normal"
              color="secondary-gray"
              size="md"
              onClick={closeBankInformationDrawer}
            >
              Back
            </Button>
          </>,
        ]}
      >
        <div className="flex flex-col gap-6">
          {vendorDetail ? (
            <div>
              <label className="input-label">Vendor Name</label>
              <div className="flex items-center gap-2">
                <p className="text-lg font-semibold text-gray-900">{vendorDetail?.vendor_information['name']}</p>
                <Link href={`/dashboard/external/vendor-adm/${vendorDetail?.id}`}>
                  <LinkExternal02Icon className="h-5 w-5 stroke-gray-500" />
                </Link>
              </div>
            </div>
          ) : (
            <div>
              <label className="input-label">Requester Name</label>
              <p className="text-lg font-semibold text-gray-900">{prDetail.requested_by.name}</p>
            </div>
          )}
          <div className="h-px w-full bg-gray-200"></div>
          <div>
            <label className="input-label">Beneficiary Name</label>
            <p className="text-lg font-semibold text-gray-900">
              {vendorDetail ? vendorDetail?.vendor_payment.bank_acc_name : prDetail.requested_by['bank_acc_name']}
            </p>
          </div>
          <div>
            <label className="input-label">Bank Name</label>
            <p className="text-lg font-semibold text-gray-900">
              {vendorDetail ? vendorDetail?.vendor_payment.bank_name : prDetail.requested_by['bank_name']}
            </p>
          </div>
          <div>
            <label className="input-label">Bank Account Number</label>
            <p className="text-lg font-semibold text-gray-900">
              {vendorDetail ? vendorDetail?.vendor_payment.bank_acc_number : prDetail.requested_by['bank_acc_number']}
            </p>
          </div>
        </div>
      </Drawer>

      {/* Payment rejected */}
      <Modal
        icon={<Save01Icon className="h-6 w-6 stroke-warning-600" />}
        theme={theme.WARNING}
        modalTitle="Reject this request?"
        modalDescription="Please make sure to give reason why it rejected"
        stateModal={isOpenModal.checkingPaymentRejected}
        handleCloseModal={closeRejectPayment}
      >
        <form className="mt-6" onSubmit={handleSubmit(rejectPaymentSubmit)}>
          <textarea
            {...register('rejection_note', {
              required: 'Message is required field',
            })}
            id="rejection_note"
            className={cn(
              'form-textarea w-full resize-none rounded-lg border px-3.5 py-3 text-gray-900 shadow-xs placeholder:text-gray-500 focus:ring-4 disabled:border-gray-300 disabled:bg-gray-50',
              errors.rejection_note
                ? 'border-error-300 focus:border-error-300 focus:ring-error-100'
                : 'border-gray-300 focus:border-primary-300 focus:ring-primary-100',
            )}
            rows={5}
            placeholder="Enter a message..."
          ></textarea>
          {errors.rejection_note && <span className="input-hint-text error">{errors.rejection_note?.message}</span>}
          <div className="mt-8 flex items-center justify-between gap-3">
            <Button
              type="button"
              btnType="normal"
              color="secondary-gray"
              className="w-full justify-center"
              size="lg"
              onClick={closeRejectPayment}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              btnType="normal"
              color="primary"
              className="w-full justify-center"
              size="lg"
              isLoading={loadingButtonStatement.PMBCFinanceRejection}
            >
              Confirm
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Activity */}
      <Drawer
        isOpen={viewLogActivityDrawer}
        setIsOpen={setViewLogActivityDrawer}
        title="Log Activity"
        description={prDetail?.number.toUpperCase()}
        icon={<FileSearch02Icon className="h-5 w-5 stroke-primary-600" />}
        usingFooter={false}
        drawerWidth="w-[28rem]"
      >
        <div id="log-activity-container">
          {paymentRequestLogs?.map((log) => (
            <div key={log.created_at} className="log-activity-card relative flex items-start gap-3">
              <div className="shrink-0">
                <Image
                  className="h-12 w-12 rounded-full object-cover"
                  src={log.user['avatar_url']}
                  alt={log.user.employee_pass_photo}
                  width={48}
                  height={48}
                />
              </div>
              <div>
                <div className="inline-flex items-center gap-2">
                  <p className="text-sm font-medium text-gray-700">{log.user.name}</p>
                  <p className="text-xs text-gray-600">
                    {isMoreThan24Hours(log?.created_at)
                      ? dayjs(log?.created_at).local().format('dddd, DD MMM YYYY - HH:mm')
                      : dayjs(log?.created_at).local().fromNow()}
                  </p>
                </div>
                <SafeHtml className="render-html text-sm text-gray-600" html={log.message} />
                {log.body ? <p className="mt-3 text-sm text-gray-600">“{log.body}”</p> : null}
              </div>
              <span className="absolute right-0 top-0 hidden h-2.5 w-2.5 rounded-full bg-success-500"></span>
            </div>
          ))}
        </div>
      </Drawer>

      {/* Finance Process Attachment */}
      <Drawer
        isOpen={detailFinanceProcessAttachmentDrawer}
        setIsOpen={setDetailFinanceProcessAttachmentDrawer}
        title="Finance Process Attachment"
        description="Advance Perdiem Fee"
        icon={<FileSearch02Icon className="h-5 w-5 stroke-primary-600" />}
        drawerWidth="w-[28rem]"
        usingFooter={false}
      >
        <div className="flex flex-col gap-6">
          <div>
            <label htmlFor="report_documents" className="input-label">
              Transfer Receipt
            </label>
            {prDetail.report_documents ? (
              <FilePreview fileName={JSON.parse(prDetail.report_documents as unknown as string)[0]} />
            ) : (
              '-'
            )}
          </div>
          <div>
            <label className="input-label">Payment Date</label>
            <p className="text-lg font-semibold text-gray-900">
              {dayjs(prDetail.payment_date).format('ddd, DD MMM YYYY')}
            </p>
          </div>
        </div>
      </Drawer>

      {/* Delete Modal */}
      <Modal
        icon={<AlertCircleIcon className="h-6 w-6 stroke-error-500" />}
        theme={theme.ERROR}
        modalTitle="Are you sure want to delete this payment?"
        modalDescription="When you delete it, there is no way to undo the action. Please make sure you are aware that it will happen."
        modalButtons={[
          <>
            <Button
              type="button"
              btnType="normal"
              color="secondary-gray"
              className="w-full justify-center"
              size="lg"
              onClick={closeDeleteConfirmationModal}
            >
              Cancel
            </Button>
          </>,
          <>
            <Button
              type="button"
              btnType="normal"
              color="error"
              className="w-full justify-center"
              size="lg"
              onClick={deletePayment}
            >
              Yes, Sure
            </Button>
          </>,
        ]}
        stateModal={isOpenModal.deleteConfirmationModal}
        handleCloseModal={closeDeleteConfirmationModal}
      />
    </>
  )
}

export default AdvancePerdiemFeeDetail

const FinanceCheckerSection = ({
  prDetail,
  financeTeamPreAvatar,
}: {
  prDetail: PaymentRequestDetailType
  financeTeamPreAvatar: string
}) => {
  return (
    <div>
      <p className="mb-2 text-xs font-bold text-gray-500">Finance Checker</p>
      <div className="mb-4 flex items-center gap-2.5">
        {prDetail.finance_checking_process_status === null ? (
          <span className="flex h-6 w-8 shrink-0 items-center justify-center rounded-[200px] bg-gray-100 object-cover text-xs font-medium text-gray-500">
            ?
          </span>
        ) : (
          <Image
            src={financeTeamPreAvatar}
            width={32}
            height={24}
            alt={financeTeamPreAvatar}
            className="h-6 w-8 shrink-0 rounded-[200px] object-cover"
          />
        )}
        <p className="font-semibold text-gray-700">
          {prDetail.finance_checking_process_status === null
            ? 'Finance Team'
            : prDetail.finance_checking_process_by.name}
        </p>
      </div>
      <Badge
        id="finance-checker-status"
        size="sm"
        color={
          prDetail.finance_checking_process_status === null
            ? 'warning'
            : prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED
            ? 'success'
            : prDetail.finance_checking_process_status === PRFinanceCheckingStatus.REVISION
            ? 'error'
            : prDetail.finance_checking_process_status !== null
            ? 'blue'
            : 'blue'
        }
        icon="circle"
      >
        {prDetail.finance_checking_process_status === null ? 'Waiting Finance Team' : null}
        {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKING
          ? 'Ongoing Checking the Documents'
          : null}
        {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED ? 'Done Check' : null}
        {prDetail.finance_checking_process_status === PRFinanceCheckingStatus.REVISION ? 'Rejected' : null}
      </Badge>
      <p className="mt-2 text-xs text-gray-600">
        {prDetail?.finance_checking_process_at &&
          dayjs(prDetail.finance_checking_process_at as unknown as string)
            .utc()
            .local()
            .format('dddd, DD MMMM YYYY (HH:mm)')}
      </p>
    </div>
  )
}

const FinanceTeamProcessComponent = ({
  prDetail,
  financeTeamPostAvatar,
}: {
  prDetail: PaymentRequestDetailType
  financeTeamPostAvatar: string
}) => {
  if (!prDetail) return null

  return (
    <div>
      <p className="mb-2 text-xs font-bold text-gray-500">Finance Team Process</p>
      <div className="mb-4 flex items-center gap-2.5">
        {prDetail.processed_by === null ? (
          <span className="flex h-6 w-8 shrink-0 items-center justify-center rounded-[200px] bg-gray-100 object-cover text-xs font-medium text-gray-500">
            ?
          </span>
        ) : (
          <Image
            src={financeTeamPostAvatar}
            width={32}
            height={24}
            alt={financeTeamPostAvatar}
            className="h-6 w-8 shrink-0 rounded-[200px] object-cover"
          />
        )}
        <p className="font-semibold text-gray-700">
          {prDetail.processed_by === null ? 'Waiting Finance Team' : prDetail.processed_by.name}
        </p>
      </div>
      <Badge
        id="finance-team-process-status"
        size="sm"
        color={
          prDetail.processed_by === null
            ? 'warning'
            : prDetail.processed_by !== null
            ? prDetail.paid_at
              ? 'success'
              : 'pink'
            : 'blue'
        }
        icon="circle"
      >
        {prDetail.processed_by === null ? 'Waiting Finance Team to Mark this Payment' : null}
        {prDetail.processed_by !== null ? (prDetail.paid_at ? 'Done Process' : 'Wait for Process Done') : null}
      </Badge>
      <p className="mt-2 text-xs text-gray-600">
        {prDetail.processed_by &&
          prDetail?.processed_at &&
          dayjs(prDetail.processed_at as unknown as string)
            .utc()
            .local()
            .format('dddd, DD MMMM YYYY (HH:mm)')}
      </p>
    </div>
  )
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const paymentId = context.params.id
  /*
  Quite weird and tricky case, because cookies at next server won't get updated cookies (refresh_token) from middleware in normal way, so i found this amazing hint from next's github issus, finally after hour :))
  https://github.com/vercel/next.js/issues/36049
  */
  const getUpdatedCookiesFromMiddleware = context.res.getHeader('set-cookie')
  // parseAuthToken handled by resolveAuthToken helper

  const auth_token = resolveAuthToken(getUpdatedCookiesFromMiddleware, context.req.cookies.auth_token)

  const programApi = new ProgramApi(createAPIConfig(auth_token as string))
  const requisitionFormApi = new RequisitionFormApi(createAPIConfig(auth_token as string))
  const paymentRequestApi = new PaymentRequestApi(createAPIConfig(auth_token as string))
  const metadataApi = new MetadataApi(createAPIConfig(auth_token as string))
  const fileApi = new FilesApi(createAPIConfig(auth_token as string))

  try {
    const getPrDetail = await paymentRequestApi.pRControllerGetDetailPaymentRequest(paymentId as string)

    const prDetail = getPrDetail.data.data

    const getRfDetail = await requisitionFormApi.rFControllerGetRfDetail(
      prDetail.program_id,
      prDetail.projects[0].id,
      prDetail.rf_id,
    )

    const getProgram = await programApi.programControllerGetProgramDetail(prDetail.program_id)

    const authTokenJWT = safeDecodeJwt(auth_token)

    if (!authTokenJWT) {
      return { redirect: { destination: '/refresh', permanent: false } }
    }
    const checkUserRole = checkIsLoggedInRoleAll(authTokenJWT.payload['role'])

    if (!checkUserRole) {
      return {
        notFound: true,
      }
    }

    const programDetail = getProgram.data.data

    let buttonHidden = false
    let buttonDisabled = false
    let approvalBy = null

    if (authTokenJWT.payload['employee_id'] === programDetail.program_manager.id) {
      approvalBy = PRApprovalBy.PM
    }

    if (approvalBy == PRApprovalBy.PM) {
      if (prDetail.finance_checking_process_status !== PRFinanceCheckingStatus.CHECKED) {
        buttonDisabled = true
      } else if (prDetail.program_manager_approval === PRApprovalStatus.APPROVED) {
        buttonHidden = true
      }
    } else if (
      prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKING &&
      prDetail.finance_checking_process_by.id !== authTokenJWT.payload['employee_id']
    ) {
      buttonDisabled = true
    } else if (
      prDetail.finance_checking_process_status === PRFinanceCheckingStatus.CHECKED &&
      authTokenJWT.payload['role']?.includes(RoleDefinition.FINANCE_TEAM) &&
      prDetail.program_manager_approval !== PRApprovalStatus.APPROVED
    ) {
      buttonDisabled = true
    }

    // Related to logs and requesting S3 url
    const logsRes = await metadataApi.metadataControllerGetLogsFiltered(paymentId as string, 'PaymentRequest')
    const logs = logsRes?.data?.data
    const renderedIds = new Set()

    const uniqueLogs = logs.filter((log) => {
      if (renderedIds.has(log.user.id)) {
        return false
      }
      renderedIds.add(log.user.id)
      return true
    })

    const dispatchers = []
    for (const uniqueLog of uniqueLogs) {
      const [bucketName, fileName] = uniqueLog.user.employee_pass_photo?.split('/')
      const expiry = 3600 * 24

      const dispatcher = new Promise(async (resolve) => {
        const presignUrlRes = await fileApi.fileControllerGetPresignUrlForDownload(
          fileName,
          bucketName as any,
          expiry as number,
        )

        const presignUrl = presignUrlRes?.data.data

        uniqueLog.user['avatar_url'] = presignUrl

        resolve(uniqueLog)
      })

      dispatchers.push(dispatcher)
    }

    const logModified = await Promise.all(dispatchers)

    const paymentRequestLogs = logs.map((log) => {
      return {
        ...log,
        user: {
          ...log.user,
          avatar_url: logModified.find((logUnique) => logUnique.user.id === log.user.id)?.user.avatar_url,
        },
      }
    })
    const isHeadOfFinance = authTokenJWT.payload['role']?.includes(RoleDefinition.HEAD_OF_FINANCE)

    // Pass data to the page via props
    return {
      props: {
        programDetail,
        rfDetail: getRfDetail.data.data,
        prDetail,
        activeSidebar: 'Payment Request',
        buttonDisabled,
        buttonHidden,
        paymentRequestLogs,
        isHeadOfFinance,
      },
    }
  } catch (error) {
    if (error.message === 'Request failed with status code 500') {
      return {
        notFound: true,
      }
    }

    if (error.message === 'Request failed with status code 401') {
      return {
        redirect: {
          destination: '/refresh',
          permanent: false,
        },
      }
    }
  }
}

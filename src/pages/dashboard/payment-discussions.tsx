import { RecentPaymentDiscussions } from '@/components/RecentPaymentDiscussions'
import { GetServerSideProps } from 'next'
import { NextSeo } from 'next-seo'
import dynamic from 'next/dynamic'

const Dashboard: any = dynamic(() => import('@/layout/Dashboard').then((mod) => mod.Dashboard))

const RecentPaymentDiscussionsPage = () => {
  return (
    <>
      <NextSeo title="Recent Chat - SIM PUSKAPA" />
      <Dashboard breadcrumbLists={[{ title: 'Recent Chat', url: '' }]}>
        <div className="sim-ui-v3 space-y-5">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Recent Chat</h1>
            <p className="mt-1 text-sm text-gray-500">
              Ringkasan percakapan Payment Request. Pengguna di luar peserta hanya dapat melihat preview.
            </p>
          </div>
          <RecentPaymentDiscussions />
        </div>
      </Dashboard>
    </>
  )
}

export default RecentPaymentDiscussionsPage

export const getServerSideProps: GetServerSideProps = async () => ({
  props: {
    activeSidebar: 'Recent Chat',
  },
})

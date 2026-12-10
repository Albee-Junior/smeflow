import { useState } from 'react'
import { MailCheck } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthApiError } from '../../auth/services/authApi'
import { useAuth } from '../../auth/hooks/useAuth'
import { AuthFormError, AuthLayout, AuthSubmitButton } from '../../auth/components/AuthLayout'
import { acceptBusinessInvitation } from '../api/teamApi'

export function BusinessInvitationAcceptPage() {
  const { session, refresh } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const token = search.get('token') ?? ''
  const [error, setError] = useState('')
  const mutation = useMutation({ mutationFn: () => acceptBusinessInvitation(token) })
  const loginState = { from: { pathname: `${location.pathname}${location.search}` } }

  if (!session) {
    return <AuthLayout title="Join a business team" description="Sign in with the email address that received this invitation to continue." onSubmit={(event) => event.preventDefault()} footer={<>New to SMEFlow? <Link to="/register">Create an account</Link></>}>
      <div className="auth-result-card"><MailCheck size={24} /><strong>Your invitation link is ready.</strong><span>After creating and verifying an account, reopen this invitation link to accept it.</span></div>
      <Link className="auth-submit-button auth-link-button" to="/login" state={loginState}>Sign in to accept</Link>
    </AuthLayout>
  }

  async function accept() {
    setError('')
    try {
      const result = await mutation.mutateAsync()
      await refresh()
      navigate('/dashboard', { replace: true, state: { invitationAccepted: result.data.business.name } })
    } catch (requestError) {
      setError(requestError instanceof AuthApiError ? requestError.message : requestError instanceof Error ? requestError.message : 'The invitation could not be accepted.')
    }
  }

  if (!token || token.length > 256) {
    return <AuthLayout title="Invitation link unavailable" description="This invitation link is missing a valid token." onSubmit={(event) => event.preventDefault()}>
      <AuthFormError message="Ask the business administrator to send you a new invitation." />
      <Link className="auth-submit-button auth-link-button" to="/dashboard">Return to SMEFlow</Link>
    </AuthLayout>
  }

  return <AuthLayout title="Accept your invitation" description="Your account email must match the email address the administrator invited." onSubmit={(event) => { event.preventDefault(); void accept() }}>
    <AuthFormError message={error} />
    <AuthSubmitButton loading={mutation.isPending}>Accept invitation</AuthSubmitButton>
  </AuthLayout>
}

import re
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from resumes.models import Resume


class AccountsAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.legacy_user = User.objects.create_user(
            username="legacyuser",
            email="",
            password="LegacyPassword123!",
        )
        self.resume = Resume.objects.create(
            user=self.legacy_user,
            pdf_file=SimpleUploadedFile("legacy.pdf", b"%PDF-1.4", content_type="application/pdf"),
            company_name="Legacy Corp",
            job_title="Engineer",
            job_description="Python",
        )

    def test_legacy_username_login_and_resume_ownership_preserved(self):
        res = self.client.post(
            "/api/auth/login/",
            {"username": "legacyuser", "password": "LegacyPassword123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertIn("access", data)
        self.assertIn("refresh", data)
        self.assertEqual(data["user"]["username"], "legacyuser")

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
        resumes_res = self.client.get("/api/resumes/")
        self.assertEqual(resumes_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resumes_res.json()), 1)
        self.assertEqual(resumes_res.json()[0]["id"], self.resume.id)

    def test_case_insensitive_email_registration_and_login(self):
        reg = self.client.post(
            "/api/auth/register/",
            {
                "email": "Alice.Dev@Example.COM",
                "first_name": "Alice",
                "last_name": "Dev",
                "password": "StrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reg.json()["user"]["email"], "alice.dev@example.com")

        # Duplicate email (different casing) must be rejected
        dup = self.client.post(
            "/api/auth/register/",
            {
                "email": "alice.dev@example.com",
                "password": "StrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Case-insensitive email login
        login = self.client.post(
            "/api/auth/login/",
            {"identifier": "ALICE.DEV@example.com", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertEqual(login.json()["user"]["email"], "alice.dev@example.com")

    def test_profile_update_and_change_password(self):
        user = User.objects.create_user(
            username="bob",
            email="bob@example.com",
            password="BobPassword123!",
        )
        self.client.force_authenticate(user=user)

        patch_res = self.client.patch(
            "/api/auth/me/",
            {"first_name": "Bob", "last_name": "Builder"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.json()["first_name"], "Bob")
        self.assertEqual(patch_res.json()["last_name"], "Builder")

        bad_pw = self.client.post(
            "/api/auth/change-password/",
            {"old_password": "WrongPassword!", "new_password": "NewBobPassword123!"},
            format="json",
        )
        self.assertEqual(bad_pw.status_code, status.HTTP_400_BAD_REQUEST)

        good_pw = self.client.post(
            "/api/auth/change-password/",
            {"old_password": "BobPassword123!", "new_password": "NewBobPassword123!"},
            format="json",
        )
        self.assertEqual(good_pw.status_code, status.HTTP_200_OK)
        self.assertIn("access", good_pw.json())
        self.assertIn("refresh", good_pw.json())

        user.refresh_from_db()
        self.assertTrue(user.check_password("NewBobPassword123!"))

        # Rotated token works immediately for authenticated profile access
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {good_pw.json()['access']}")
        me_after = self.client.get("/api/auth/me/")
        self.assertEqual(me_after.status_code, status.HTTP_200_OK)

    def test_password_reset_flow_and_token_invalidation(self):
        user = User.objects.create_user(
            username="carol",
            email="carol@example.com",
            password="CarolOldPassword123!",
        )

        # Non-existent email still returns 200 generic message
        unknown = self.client.post(
            "/api/auth/password-reset/",
            {"email": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

        req = self.client.post(
            "/api/auth/password-reset/",
            {"email": "CAROL@example.com"},
            format="json",
        )
        self.assertEqual(req.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

        body = mail.outbox[0].body
        match = re.search(r"uid=([^&\s]+)&token=([^\s]+)", body)
        self.assertIsNotNone(match)
        uid, token = match.group(1), match.group(2)

        confirm = self.client.post(
            "/api/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "new_password": "CarolNewPassword123!"},
            format="json",
        )
        self.assertEqual(confirm.status_code, status.HTTP_200_OK)

        user.refresh_from_db()
        self.assertTrue(user.check_password("CarolNewPassword123!"))

        # Re-using the same token must fail
        reuse = self.client.post(
            "/api/auth/password-reset/confirm/",
            {"uid": uid, "token": token, "new_password": "AnotherPassword123!"},
            format="json",
        )
        self.assertEqual(reuse.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(GOOGLE_CLIENT_ID="test-google-client-id")
    @patch("accounts.views.google_id_token.verify_oauth2_token")
    def test_google_oauth_verification_and_account_linking(self, mock_verify):
        # 1. Unverified email rejected
        mock_verify.return_value = {
            "iss": "https://accounts.google.com",
            "aud": "test-google-client-id",
            "email": "dave@example.com",
            "email_verified": False,
        }
        unverified = self.client.post(
            "/api/auth/google/",
            {"credential": "fake-token"},
            format="json",
        )
        self.assertEqual(unverified.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Valid token creates new user with unusable password
        mock_verify.return_value = {
            "iss": "https://accounts.google.com",
            "aud": "test-google-client-id",
            "email": "Dave@Example.com",
            "email_verified": True,
            "given_name": "Dave",
            "family_name": "Smith",
        }
        created = self.client.post(
            "/api/auth/google/",
            {"credential": "valid-token"},
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_200_OK)
        self.assertEqual(created.json()["user"]["email"], "dave@example.com")
        self.assertFalse(created.json()["user"]["has_usable_password"])

        # 3. Valid token links to existing account with verified email
        mock_verify.return_value = {
            "iss": "accounts.google.com",
            "aud": "test-google-client-id",
            "email": "dave@example.com",
            "email_verified": True,
        }
        linked = self.client.post(
            "/api/auth/google/",
            {"credential": "valid-token-2"},
            format="json",
        )
        self.assertEqual(linked.status_code, status.HTTP_200_OK)
        self.assertEqual(linked.json()["user"]["id"], created.json()["user"]["id"])

    @override_settings(GOOGLE_CLIENT_ID="test-google-client-id")
    @patch("accounts.views.google_id_token.verify_oauth2_token")
    def test_google_oauth_refuses_legacy_duplicate_emails(self, mock_verify):
        User.objects.create_user(username="dup1", email="dup@example.com", password="Password123!")
        User.objects.create_user(username="dup2", email="dup@example.com", password="Password123!")

        mock_verify.return_value = {
            "iss": "https://accounts.google.com",
            "aud": "test-google-client-id",
            "email": "dup@example.com",
            "email_verified": True,
        }
        res = self.client.post(
            "/api/auth/google/",
            {"credential": "valid-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)

    def test_registration_email_verification_and_single_use(self):
        reg = self.client.post(
            "/api/auth/register/",
            {"email": "eve@example.com", "password": "EvePassword123!"},
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.assertTrue(reg.json()["email_verification_sent"])
        self.assertEqual(len(mail.outbox), 1)

        match = re.search(r"token=([^\s]+)", mail.outbox[0].body)
        self.assertIsNotNone(match)
        token = match.group(1)

        verify = self.client.post(
            "/api/auth/verify-email/",
            {"token": token},
            format="json",
        )
        self.assertEqual(verify.status_code, status.HTTP_200_OK)
        self.assertEqual(verify.json()["email"], "eve@example.com")

        # Single-use token cannot be replayed
        replay = self.client.post(
            "/api/auth/verify-email/",
            {"token": token},
            format="json",
        )
        self.assertEqual(replay.status_code, status.HTTP_400_BAD_REQUEST)

    def test_email_change_verification_flow(self):
        user = User.objects.create_user(
            username="frank",
            email="frank@example.com",
            password="FrankPassword123!",
        )
        User.objects.create_user(
            username="taken",
            email="taken@example.com",
            password="TakenPassword123!",
        )

        # Unauthenticated request rejected
        unauth = self.client.post(
            "/api/auth/email-change/",
            {"new_email": "frank.new@example.com"},
            format="json",
        )
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=user)

        # Duplicate email rejected
        dup = self.client.post(
            "/api/auth/email-change/",
            {"new_email": "TAKEN@example.com"},
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid request sends verification link without changing email yet
        req = self.client.post(
            "/api/auth/email-change/",
            {"new_email": "Frank.New@Example.com"},
            format="json",
        )
        self.assertEqual(req.status_code, status.HTTP_200_OK)
        self.assertEqual(req.json()["pending_email"], "frank.new@example.com")
        user.refresh_from_db()
        self.assertEqual(user.email, "frank@example.com")

        match = re.search(r"token=([^\s]+)", mail.outbox[-1].body)
        self.assertIsNotNone(match)
        token = match.group(1)

        confirm = self.client.post(
            "/api/auth/email-change/confirm/",
            {"token": token},
            format="json",
        )
        self.assertEqual(confirm.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertEqual(user.email, "frank.new@example.com")

        # Single-use replay fails
        replay = self.client.post(
            "/api/auth/email-change/confirm/",
            {"token": token},
            format="json",
        )
        self.assertEqual(replay.status_code, status.HTTP_400_BAD_REQUEST)

    def test_upload_rejects_non_pdf_file(self):
        self.client.force_authenticate(user=self.legacy_user)
        bad_file = SimpleUploadedFile("malware.exe", b"MZ\x90\x00", content_type="application/octet-stream")
        res = self.client.post(
            "/api/resumes/upload/",
            {"pdf_file": bad_file, "company_name": "Co", "job_title": "Dev", "job_description": "Py"},
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

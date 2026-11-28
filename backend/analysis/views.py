from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from resumes.models import Resume
from .models import Analysis
from .ai_service import analyze_resume_with_ai
from .matching_service import compute_job_match
from .improvement_service import ImprovementServiceError, generate_resume_improvements


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def analyze_resume(request, resume_id):
    try:
        resume = Resume.objects.get(id=resume_id, user=request.user)
    except Resume.DoesNotExist:
        return Response({"error": "Resume not found"}, status=status.HTTP_404_NOT_FOUND)

    # Return existing analysis if already done
    if hasattr(resume, "analysis"):
        return Response({"feedback": resume.analysis.feedback})

    try:
        feedback = analyze_resume_with_ai(
            pdf_path=resume.pdf_file.path,
            job_title=resume.job_title,
            job_description=resume.job_description,
            company_name=resume.company_name,
        )
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    # Save analysis to DB
    analysis = Analysis.objects.create(resume=resume, feedback=feedback)

    # Also save feedback on the resume itself for easy access
    resume.feedback = feedback
    resume.save()

    return Response({"feedback": feedback})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def match_resume_to_job(request, resume_id):
    """Compute an explainable match report between a user's resume PDF and its job description."""
    try:
        resume = Resume.objects.get(id=resume_id, user=request.user)
    except Resume.DoesNotExist:
        return Response({"error": "Resume not found"}, status=status.HTTP_404_NOT_FOUND)

    try:
        pdf_path = resume.pdf_file.path
    except ValueError:
        return Response(
            {"error": "No PDF file associated with this resume"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        result = compute_job_match(
            pdf_path=pdf_path,
            job_description=resume.job_description,
            job_title=resume.job_title,
        )
    except FileNotFoundError:
        return Response(
            {"error": "Resume PDF file could not be found"},
            status=status.HTTP_404_NOT_FOUND,
        )
    except Exception as e:
        return Response(
            {"error": f"Failed to compute job match: {str(e)}"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    return Response(result, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def improve_resume(request, resume_id):
    """Generate on-demand, non-fabricated resume improvement suggestions."""
    try:
        resume = Resume.objects.get(id=resume_id, user=request.user)
    except Resume.DoesNotExist:
        return Response({"error": "Resume not found"}, status=status.HTTP_404_NOT_FOUND)

    try:
        pdf_path = resume.pdf_file.path
    except ValueError:
        return Response(
            {"error": "No PDF file associated with this resume"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    focus = ""
    if isinstance(request.data, dict):
        focus = str(request.data.get("focus") or "")[:300]

    try:
        result = generate_resume_improvements(
            pdf_path=pdf_path,
            job_title=resume.job_title,
            job_description=resume.job_description,
            company_name=resume.company_name,
            focus=focus,
        )
    except ImprovementServiceError as exc:
        return Response({"error": exc.message}, status=exc.status_code)
    except Exception:
        return Response(
            {"error": "Failed to generate resume improvements."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    return Response(result, status=status.HTTP_200_OK)
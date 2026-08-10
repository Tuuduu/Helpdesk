using BishreltHelpdesk.Application.DTOs.ComputerTransfers;
using BishreltHelpdesk.Application.Interfaces;
using BishreltHelpdesk.Domain.Entities;
using BishreltHelpdesk.Domain.Enums;
using BishreltHelpdesk.Domain.Exceptions;
using BishreltHelpdesk.Domain.Interfaces;
using BishreltHelpdesk.Domain.Interfaces.Repositories;
using BishreltHelpdesk.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace BishreltHelpdesk.Infrastructure.Services;

public class ComputerTransferService : IComputerTransferService
{
    private readonly IComputerRepository _computerRepository;
    private readonly IComputerTransferRequestRepository _transferRepository;
    private readonly IUserRepository _userRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserService _currentUser;
    private readonly INotificationService _notifications;
    private readonly ITransferWorkflowService _workflowService;
    private readonly AppDbContext _context;
    private readonly IRealtimeNotifier _realtime;

    public ComputerTransferService(
        IComputerRepository computerRepository,
        IComputerTransferRequestRepository transferRepository,
        IUserRepository userRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserService currentUser,
        INotificationService notifications,
        ITransferWorkflowService workflowService,
        AppDbContext context,
        IRealtimeNotifier realtime)
    {
        _computerRepository = computerRepository;
        _transferRepository = transferRepository;
        _userRepository = userRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _notifications = notifications;
        _workflowService = workflowService;
        _context = context;
        _realtime = realtime;
    }

    public async Task<TransferRequestResponse> GetByIdAsync(Guid id)
    {
        var transfer = await LoadTransferAsync(id);

        var userId = _currentUser.UserId;
        var isParticipant = userId == transfer.FromUserId
            || userId == transfer.ToUserId
            || userId == transfer.RequestedByUserId;
        // GetListAsync-ийн хамрах хүрээтэй ижил: Admin+/МТ инженер бүгдийг харна
        var isGlobalViewer = _currentUser.Role == UserRole.SuperAdmin
            || _currentUser.Role == UserRole.Admin
            || _currentUser.Role == UserRole.ITStorekeeper;
        // Нягтлан — өөрийн компанид хамаатай шилжүүлэг
        var isCompanyAccountant = _currentUser.Role == UserRole.Accountant
            && _currentUser.CompanyId.HasValue
            && (_currentUser.CompanyId == transfer.Computer.CompanyId
                || _currentUser.CompanyId == transfer.FromUser.CompanyId
                || _currentUser.CompanyId == transfer.ToUser.CompanyId);
        var isWorkflowApprover = userId.HasValue
            && await IsAnyStepApproverAsync(transfer.Computer.CompanyId, userId.Value);

        if (!isParticipant && !isGlobalViewer && !isCompanyAccountant && !isWorkflowApprover)
            throw new ForbiddenException("Энэ хүсэлт дээр хандах эрхгүй байна");

        return await BuildResponseAsync(transfer);
    }

    public async Task<TransferRequestResponse> CreateAsync(CreateTransferRequestRequest request)
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        if (string.IsNullOrWhiteSpace(request.Reason))
            throw new BadRequestException("Шилжүүлгийн шалтгаан заавал бөглөнө");

        var computer = await _computerRepository.GetWithDetailsAsync(request.ComputerId)
            ?? throw new NotFoundException("Компьютер олдсонгүй");

        if (computer.OwnerUserId != userId)
        {
            // Нөөц данс дээрх компьютерийг Admin, МТ инженер, Хүний нөөц
            // шинэ ажилтанд хуваарилах хүсэлт үүсгэж болно
            var owner = await _userRepository.GetByIdAsync(computer.OwnerUserId);
            var canAssignFromReserve =
                owner?.IsReserveAccount == true &&
                (_currentUser.Role == UserRole.SuperAdmin ||
                 _currentUser.Role == UserRole.Admin ||
                 _currentUser.Role == UserRole.ITStorekeeper ||
                 _currentUser.Role == UserRole.HRManager);

            if (!canAssignFromReserve)
                throw new ForbiddenException("Зөвхөн өөрийн эзэмшилд байгаа эсвэл нөөц дансны компьютер дээр шилжүүлэх хүсэлт үүсгэх боломжтой");
        }

        if (computer.Status != ComputerStatus.Active)
            throw new BadRequestException("Зөвхөн идэвхтэй (Active) төлөвт байгаа компьютер шилжүүлэх боломжтой");

        if (request.ToUserId == userId)
            throw new BadRequestException("Өөрийн рүүгээ шилжүүлэх боломжгүй");

        var toUser = await _userRepository.GetByIdAsync(request.ToUserId)
            ?? throw new NotFoundException("Хүлээн авагч хэрэглэгч олдсонгүй");

        if (!toUser.IsActive)
            throw new BadRequestException("Хүлээн авагч хэрэглэгч идэвхгүй байна");

        var steps = await _workflowService.LoadStepsForCompanyAsync(computer.CompanyId, WorkflowType.Transfer);

        var transfer = new ComputerTransferRequest
        {
            Id = Guid.NewGuid(),
            ComputerId = computer.Id,
            FromUserId = computer.OwnerUserId,
            ToUserId = request.ToUserId,
            RequestedByUserId = userId,
            Reason = request.Reason.Trim(),
            CurrentStepIndex = steps.Count == 0 ? -1 : 0,
            Status = steps.Count == 0
                ? TransferRequestStatus.PendingReceiver
                : TransferRequestStatus.PendingApproval
        };

        computer.Status = ComputerStatus.InTransfer;

        await _transferRepository.AddAsync(transfer);
        await _unitOfWork.SaveChangesAsync();

        if (steps.Count == 0)
        {
            await _notifications.CreateAsync(
                recipientId: transfer.ToUserId,
                title: "Компьютер хүлээн авах хүсэлт",
                message: $"{computer.AssetCode} компьютерийг танд шилжүүлж байна. Та хүлээн авах эсэхээ батална уу.",
                type: "ComputerTransfer.PendingReceiver",
                relatedTransferId: transfer.Id);
        }
        else
        {
            await NotifyStepApproversAsync(steps[0], transfer, computer);
        }

        await _realtime.TransfersChangedAsync();
        return await GetByIdAsync(transfer.Id);
    }

    public async Task<TransferRequestResponse> ApproveCurrentStepAsync(Guid id, ApprovalActionRequest request)
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        var transfer = await LoadTransferAsync(id);
        if (transfer.Status != TransferRequestStatus.PendingApproval)
            throw new BadRequestException("Энэ хүсэлт батлах төлөвт байхгүй байна");

        var steps = await _workflowService.LoadStepsForCompanyAsync(transfer.Computer.CompanyId, WorkflowType.Transfer);
        if (transfer.CurrentStepIndex < 0 || transfer.CurrentStepIndex >= steps.Count)
            throw new BadRequestException("Workflow алхам алдаатай");

        var currentStep = steps[transfer.CurrentStepIndex];
        if (!currentStep.Approvers.Any(a => a.UserId == userId))
            throw new ForbiddenException("Та энэ алхмыг батлах эрхгүй байна");

        var approval = new TransferStepApproval
        {
            Id = Guid.NewGuid(),
            TransferId = transfer.Id,
            StepOrder = currentStep.Order,
            ApprovedByUserId = userId,
            ApprovedAt = DateTime.UtcNow,
            Note = request.Note?.Trim()
        };
        await _context.TransferStepApprovals.AddAsync(approval);

        var isLastStep = transfer.CurrentStepIndex >= steps.Count - 1;
        if (isLastStep)
        {
            transfer.Status = TransferRequestStatus.PendingReceiver;
            await _unitOfWork.SaveChangesAsync();

            await _notifications.CreateAsync(
                recipientId: transfer.ToUserId,
                title: "Компьютер хүлээн авах хүсэлт",
                message: $"{transfer.Computer.AssetCode} компьютер бүх алхмыг батлуулсан. Та хүлээн авах эсэхээ батална уу.",
                type: "ComputerTransfer.PendingReceiver",
                relatedTransferId: transfer.Id);
        }
        else
        {
            transfer.CurrentStepIndex++;
            await _unitOfWork.SaveChangesAsync();
            await NotifyStepApproversAsync(steps[transfer.CurrentStepIndex], transfer, transfer.Computer);
        }

        await _realtime.TransfersChangedAsync();
        return await GetByIdAsync(transfer.Id);
    }

    public async Task<TransferRequestResponse> RejectCurrentStepAsync(Guid id, ApprovalActionRequest request)
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        var transfer = await LoadTransferAsync(id);
        if (transfer.Status != TransferRequestStatus.PendingApproval)
            throw new BadRequestException("Энэ хүсэлт батлах төлөвт байхгүй байна");

        var steps = await _workflowService.LoadStepsForCompanyAsync(transfer.Computer.CompanyId, WorkflowType.Transfer);
        if (transfer.CurrentStepIndex < 0 || transfer.CurrentStepIndex >= steps.Count)
            throw new BadRequestException("Workflow алхам алдаатай");

        var currentStep = steps[transfer.CurrentStepIndex];
        if (!currentStep.Approvers.Any(a => a.UserId == userId))
            throw new ForbiddenException("Та энэ алхмыг татгалзах эрхгүй байна");

        var approval = new TransferStepApproval
        {
            Id = Guid.NewGuid(),
            TransferId = transfer.Id,
            StepOrder = currentStep.Order,
            ApprovedByUserId = userId,
            ApprovedAt = DateTime.UtcNow,
            Note = "ТАТГАЛЗСАН: " + (request.Note?.Trim() ?? "")
        };
        await _context.TransferStepApprovals.AddAsync(approval);

        transfer.Status = TransferRequestStatus.Rejected;
        transfer.Computer.Status = ComputerStatus.Active;

        await _unitOfWork.SaveChangesAsync();

        await NotifyRejectionAsync(transfer, $"'{currentStep.Name}' алхамд татгалзсан");

        await _realtime.TransfersChangedAsync();
        return await GetByIdAsync(transfer.Id);
    }

    public async Task<TransferRequestResponse> DirectToReserveAsync(DirectReserveTransferRequest request)
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        if (_currentUser.Role != UserRole.SuperAdmin)
            throw new ForbiddenException("Зөвхөн Супер админ шууд шилжүүлэх боломжтой");

        if (string.IsNullOrWhiteSpace(request.Reason))
            throw new BadRequestException("Шилжүүлгийн шалтгаан заавал бөглөнө");

        var computer = await _computerRepository.GetWithDetailsAsync(request.ComputerId)
            ?? throw new NotFoundException("Компьютер олдсонгүй");

        var reserve = await _context.Users
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == request.ToUserId)
            ?? throw new NotFoundException("Нөөц данс олдсонгүй");

        if (!reserve.IsReserveAccount)
            throw new BadRequestException("Сонгосон хэрэглэгч нөөц данс биш байна");
        if (!reserve.IsActive)
            throw new BadRequestException("Нөөц данс идэвхгүй байна");
        if (computer.OwnerUserId == reserve.Id)
            throw new BadRequestException("Энэ компьютер аль хэдийн тухайн нөөц дансанд байна");

        // Хагас дууссан хүсэлт байвал өгөгдөл зөрөхөөс сэргийлж зогсооно.
        // Status шалгалтаас ӨМНӨ — учир нь хүсэлт үүсэхэд компьютер InTransfer
        // болдог тул эсрэг дарааллаар бол шалтгаан нь ойлгомжгүй мессеж гарна.
        var pending = await _context.ComputerTransferRequests
            .AnyAsync(t => t.ComputerId == computer.Id
                && (t.Status == TransferRequestStatus.PendingApproval
                    || t.Status == TransferRequestStatus.PendingReceiver));
        if (pending)
            throw new BadRequestException(
                "Энэ компьютер дээр хүлээгдэж буй шилжүүлгийн хүсэлт байна. "
                + "Эхлээд түүнийг дуусгах эсвэл цуцлана уу.");

        // Засварт/хасагдсан компьютерийг чирж авбал тухайн урсгал чимээгүй
        // тасрах тул зөвхөн Active төлөвт зөвшөөрнө
        if (computer.Status != ComputerStatus.Active)
            throw new BadRequestException(
                "Зөвхөн идэвхтэй (Active) төлөвт байгаа компьютерийг нөөц рүү шилжүүлэх боломжтой");

        var oldOwnerId = computer.OwnerUserId;

        // Батлагдсан төлөвтэйгээр шууд үүсгэнэ (алхам байхгүй)
        var transfer = new ComputerTransferRequest
        {
            Id = Guid.NewGuid(),
            ComputerId = computer.Id,
            FromUserId = oldOwnerId,
            ToUserId = reserve.Id,
            RequestedByUserId = userId,
            Reason = request.Reason.Trim(),
            CurrentStepIndex = -1,
            Status = TransferRequestStatus.Approved,
            ReceiverActionAt = DateTime.UtcNow,
            ReceiverNote = "Супер админ шууд шилжүүлэв",
        };

        await using var tx = await _context.Database.BeginTransactionAsync();
        try
        {
            await _transferRepository.AddAsync(transfer);

            // Эзэмшлийг шилжүүлэх — энгийн урсгалын дуусгах логиктой ижил
            computer.OwnerUserId = reserve.Id;
            computer.CompanyId = reserve.CompanyId;
            computer.Position = string.IsNullOrWhiteSpace(reserve.Position)
                ? computer.Position
                : reserve.Position;
            computer.Department = reserve.Department?.Name;
            computer.Status = ComputerStatus.Active;

            await _context.ComputerTransferHistories.AddAsync(new ComputerTransferHistory
            {
                Id = Guid.NewGuid(),
                ComputerId = computer.Id,
                FromUserId = oldOwnerId,
                ToUserId = reserve.Id,
                TransferredAt = DateTime.UtcNow,
                ApprovedByStorekeeperId = userId,
                RequestId = transfer.Id,
                Note = request.Reason.Trim(),
            });

            await _unitOfWork.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }

        // Хуучин эзэмшигчид мэдэгдэнэ (өөрөө хийсэн бол давхардуулахгүй)
        if (oldOwnerId != userId)
        {
            await _notifications.CreateAsync(
                recipientId: oldOwnerId,
                title: "Компьютер нөөц данс руу шилжлээ",
                message: $"{computer.AssetCode} компьютер таны эзэмшлээс "
                    + $"{reserve.FullName} (нөөц) руу шилжлээ. Шалтгаан: {request.Reason.Trim()}",
                type: "ComputerTransfer.DirectToReserve",
                relatedTransferId: transfer.Id);
        }

        await _realtime.TransfersChangedAsync();

        return await GetByIdAsync(transfer.Id);
    }

    public async Task<TransferRequestResponse> ApproveByReceiverAsync(Guid id, ReceiverActionRequest request)
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        var transfer = await LoadTransferAsync(id);
        // Нөөц данс руу шилжүүлэхэд хүлээн авалтыг хөрөнгө хариуцагч
        // (Admin/МТ инженер) нөөц дансны нэрийн өмнөөс баталж болно
        var isReserveProxy = transfer.ToUser != null
            && transfer.ToUser.IsReserveAccount
            && (_currentUser.Role == UserRole.SuperAdmin
                || _currentUser.Role == UserRole.Admin
                || _currentUser.Role == UserRole.ITStorekeeper);
        if (transfer.ToUserId != userId && !isReserveProxy)
            throw new ForbiddenException("Зөвхөн хүлээн авагч өөрөө батлах боломжтой");
        if (transfer.Status != TransferRequestStatus.PendingReceiver)
            throw new BadRequestException("Энэ хүсэлт хүлээн авагчийн батлах төлөвт байхгүй байна");

        var receiver = await _context.Users
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == transfer.ToUserId)
            ?? throw new NotFoundException("Хүлээн авагч олдсонгүй");

        var lastApproval = transfer.StepApprovals
            .OrderByDescending(a => a.StepOrder)
            .FirstOrDefault(a => !(a.Note ?? "").StartsWith("ТАТГАЛЗСАН"));
        var approverIdForHistory = lastApproval?.ApprovedByUserId ?? userId;

        await using var tx = await _context.Database.BeginTransactionAsync();
        try
        {
            transfer.Status = TransferRequestStatus.Approved;
            transfer.ReceiverActionAt = DateTime.UtcNow;
            transfer.ReceiverNote = request.Note?.Trim();

            var oldOwnerId = transfer.Computer.OwnerUserId;
            transfer.Computer.OwnerUserId = transfer.ToUserId;
            transfer.Computer.CompanyId = receiver.CompanyId;
            transfer.Computer.Position = string.IsNullOrWhiteSpace(receiver.Position)
                ? transfer.Computer.Position
                : receiver.Position;
            transfer.Computer.Department = receiver.Department?.Name;
            transfer.Computer.Status = ComputerStatus.Active;

            var history = new ComputerTransferHistory
            {
                Id = Guid.NewGuid(),
                ComputerId = transfer.Computer.Id,
                FromUserId = oldOwnerId,
                ToUserId = transfer.ToUserId,
                TransferredAt = DateTime.UtcNow,
                ApprovedByStorekeeperId = approverIdForHistory,
                RequestId = transfer.Id,
                Note = request.Note?.Trim()
            };
            await _context.ComputerTransferHistories.AddAsync(history);
            await _unitOfWork.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }

        await _notifications.CreateAsync(
            recipientId: transfer.FromUserId,
            title: "Шилжүүлэг батлагдлаа",
            message: $"{transfer.Computer.AssetCode} компьютерийн шилжүүлэг батлагдаж дууслаа.",
            type: "ComputerTransfer.Approved",
            relatedTransferId: transfer.Id);
        if (transfer.RequestedByUserId != transfer.FromUserId)
        {
            await _notifications.CreateAsync(
                recipientId: transfer.RequestedByUserId,
                title: "Шилжүүлэг батлагдлаа",
                message: $"{transfer.Computer.AssetCode} компьютерийн шилжүүлэг батлагдаж дууслаа.",
                type: "ComputerTransfer.Approved",
                relatedTransferId: transfer.Id);
        }

        await _realtime.TransfersChangedAsync();
        return await GetByIdAsync(transfer.Id);
    }

    public async Task<TransferRequestResponse> RejectByReceiverAsync(Guid id, ReceiverActionRequest request)
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        var transfer = await LoadTransferAsync(id);
        var isReserveProxy = transfer.ToUser != null
            && transfer.ToUser.IsReserveAccount
            && (_currentUser.Role == UserRole.SuperAdmin
                || _currentUser.Role == UserRole.Admin
                || _currentUser.Role == UserRole.ITStorekeeper);
        if (transfer.ToUserId != userId && !isReserveProxy)
            throw new ForbiddenException("Зөвхөн хүлээн авагч өөрөө татгалзах боломжтой");
        if (transfer.Status != TransferRequestStatus.PendingReceiver)
            throw new BadRequestException("Энэ хүсэлт хүлээн авагчийн батлах төлөвт байхгүй байна");

        transfer.Status = TransferRequestStatus.Rejected;
        transfer.ReceiverActionAt = DateTime.UtcNow;
        transfer.ReceiverNote = request.Note?.Trim();
        transfer.Computer.Status = ComputerStatus.Active;

        await _unitOfWork.SaveChangesAsync();

        await NotifyRejectionAsync(transfer, "Хүлээн авагч татгалзсан");

        await _realtime.TransfersChangedAsync();
        return await GetByIdAsync(transfer.Id);
    }

    public async Task<List<TransferRequestListItem>> GetMyPendingApprovalsAsync()
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        var stepOrdersByCompany = await _context.TransferWorkflowSteps
            .Where(s => s.Approvers.Any(a => a.UserId == userId))
            .Select(s => new { s.CompanyId, s.Order })
            .ToListAsync();

        if (stepOrdersByCompany.Count == 0) return new List<TransferRequestListItem>();

        var allMatchingCompanies = stepOrdersByCompany.Select(x => x.CompanyId).Distinct().ToList();

        var transfers = await _transferRepository.QueryWithIncludes()
            .Where(r => r.Status == TransferRequestStatus.PendingApproval)
            .Where(r => allMatchingCompanies.Contains(r.Computer.CompanyId))
            .OrderBy(r => r.CreatedAt)
            .ToListAsync();

        var result = new List<TransferRequestListItem>();
        foreach (var t in transfers)
        {
            var hit = stepOrdersByCompany.Any(x =>
                x.CompanyId == t.Computer.CompanyId && x.Order == t.CurrentStepIndex);
            if (!hit) continue;

            result.Add(new TransferRequestListItem
            {
                Id = t.Id,
                ComputerId = t.ComputerId,
                AssetCode = t.Computer.AssetCode,
                ComputerLabel = t.Computer.Brand + " " + t.Computer.Model,
                FromUserName = t.FromUser.FullName,
                ToUserName = t.ToUser.FullName,
                ToUserDepartment = t.ToUser.Department?.Name,
                Status = t.Status.ToString(),
                Reason = t.Reason,
                CreatedAt = t.CreatedAt
            });
        }
        return result;
    }

    public async Task<List<TransferRequestListItem>> GetPendingForReceiverAsync()
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        // Хөрөнгө хариуцагчид нөөц данс руу ирсэн хүлээн авалтыг давхар харна
        var isAssetManager = _currentUser.Role == UserRole.SuperAdmin
            || _currentUser.Role == UserRole.Admin
            || _currentUser.Role == UserRole.ITStorekeeper;

        return await _transferRepository.QueryWithIncludes()
            .Where(r => r.Status == TransferRequestStatus.PendingReceiver
                && (r.ToUserId == userId
                    || (isAssetManager && r.ToUser.IsReserveAccount)))
            .OrderBy(r => r.CreatedAt)
            .Select(r => new TransferRequestListItem
            {
                Id = r.Id,
                ComputerId = r.ComputerId,
                AssetCode = r.Computer.AssetCode,
                ComputerLabel = r.Computer.Brand + " " + r.Computer.Model,
                FromUserName = r.FromUser.FullName,
                ToUserName = r.ToUser.FullName,
                ToUserDepartment = r.ToUser.Department != null ? r.ToUser.Department.Name : null,
                Status = r.Status.ToString(),
                Reason = r.Reason,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<List<TransferRequestListItem>> GetListAsync()
    {
        var userId = _currentUser.UserId
            ?? throw new ForbiddenException("Нэвтрэх шаардлагатай");

        var query = _transferRepository.QueryWithIncludes().AsQueryable();

        // Хамрах хүрээ: Admin+/МТ инженер — бүгд; Нягтлан — өөрийн компанийн
        // болон өөрт холбоотой; бусад — зөвхөн өөрт холбоотой хүсэлтүүд
        if (_currentUser.Role == UserRole.SuperAdmin
            || _currentUser.Role == UserRole.Admin
            || _currentUser.Role == UserRole.ITStorekeeper)
        {
            // бүгд
        }
        else if (_currentUser.Role == UserRole.Accountant && _currentUser.CompanyId.HasValue)
        {
            // Компанийн хамаарлыг From/To хэрэглэгчээр НЬ давхар шалгана —
            // Computer.CompanyId нь шилжүүлэг дуусахад өөрчлөгддөг тул
            var companyId = _currentUser.CompanyId.Value;
            query = query.Where(r =>
                r.Computer.CompanyId == companyId ||
                r.FromUser.CompanyId == companyId ||
                r.ToUser.CompanyId == companyId ||
                r.FromUserId == userId ||
                r.ToUserId == userId ||
                r.RequestedByUserId == userId);
        }
        else
        {
            query = query.Where(r =>
                r.FromUserId == userId ||
                r.ToUserId == userId ||
                r.RequestedByUserId == userId);
        }

        return await query
            .OrderByDescending(r => r.CreatedAt)
            .Take(200)
            .Select(r => new TransferRequestListItem
            {
                Id = r.Id,
                ComputerId = r.ComputerId,
                AssetCode = r.Computer.AssetCode,
                ComputerLabel = r.Computer.Brand + " " + r.Computer.Model,
                FromUserName = r.FromUser.FullName,
                ToUserName = r.ToUser.FullName,
                ToUserDepartment = r.ToUser.Department != null ? r.ToUser.Department.Name : null,
                Status = r.Status.ToString(),
                Reason = r.Reason,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<List<ReserveHistoryItem>> GetReserveHistoryAsync()
    {
        // Нөөц данс руу орсон/гарсан бүх шилжүүлгийн түүх
        return await _context.ComputerTransferHistories
            .Where(h =>
                h.ToUser.IsReserveAccount ||
                (h.FromUser != null && h.FromUser.IsReserveAccount))
            .OrderByDescending(h => h.TransferredAt)
            .Take(200)
            .Select(h => new ReserveHistoryItem
            {
                Id = h.Id,
                ComputerId = h.ComputerId,
                AssetCode = h.Computer.AssetCode,
                ComputerLabel = h.Computer.Brand + " " + h.Computer.Model,
                Direction = h.ToUser.IsReserveAccount ? "In" : "Out",
                FromUserName = h.FromUser != null ? h.FromUser.FullName : null,
                ToUserName = h.ToUser.FullName,
                Reason = h.Request.Reason,
                TransferredAt = h.TransferredAt,
                Note = h.Note
            })
            .ToListAsync();
    }

    public async Task<List<TransferHistoryItem>> GetHistoryAsync(Guid computerId)
    {
        var computer = await _computerRepository.GetByIdAsync(computerId)
            ?? throw new NotFoundException("Компьютер олдсонгүй");

        // Admin+/МТ инженер — бүгд; бусад нь: өөрийн компани, эзэмшсэн,
        // эсвэл нөөц дансны компьютер (Нягтлан/ХН нөөцийг хянадаг)
        var isGlobalViewer = _currentUser.Role == UserRole.SuperAdmin
            || _currentUser.Role == UserRole.Admin
            || _currentUser.Role == UserRole.ITStorekeeper;
        if (!isGlobalViewer)
        {
            var isOwner = _currentUser.UserId == computer.OwnerUserId;
            var sameCompany = _currentUser.CompanyId.HasValue
                && _currentUser.CompanyId == computer.CompanyId;
            var ownerIsReserve = await _context.Users
                .Where(u => u.Id == computer.OwnerUserId)
                .Select(u => u.IsReserveAccount)
                .FirstOrDefaultAsync();

            if (!isOwner && !sameCompany && !ownerIsReserve)
                throw new ForbiddenException("Энэ компьютерт хандах эрхгүй байна");
        }

        return await _context.ComputerTransferHistories
            .Where(h => h.ComputerId == computerId)
            .Include(h => h.FromUser)
            .Include(h => h.ToUser)
            .Include(h => h.ApprovedByStorekeeper)
            .OrderByDescending(h => h.TransferredAt)
            .Select(h => new TransferHistoryItem
            {
                Id = h.Id,
                RequestId = h.RequestId,
                FromUserName = h.FromUser != null ? h.FromUser.FullName : null,
                ToUserName = h.ToUser.FullName,
                ApprovedByStorekeeperName = h.ApprovedByStorekeeper.FullName,
                TransferredAt = h.TransferredAt,
                Note = h.Note
            })
            .ToListAsync();
    }

    // ─────────── helpers ───────────

    private async Task<ComputerTransferRequest> LoadTransferAsync(Guid id)
    {
        return await _context.ComputerTransferRequests
            .Include(r => r.Computer)
            .Include(r => r.FromUser)
            .Include(r => r.ToUser)
            .Include(r => r.RequestedByUser)
            .Include(r => r.StepApprovals)
                .ThenInclude(a => a.ApprovedByUser)
            .FirstOrDefaultAsync(r => r.Id == id)
            ?? throw new NotFoundException("Шилжүүлгийн хүсэлт олдсонгүй");
    }

    private async Task<bool> IsAnyStepApproverAsync(Guid companyId, Guid userId)
    {
        return await _context.TransferWorkflowSteps
            .Where(s => s.CompanyId == companyId)
            .AnyAsync(s => s.Approvers.Any(a => a.UserId == userId));
    }

    private async Task NotifyStepApproversAsync(
        TransferWorkflowStep step,
        ComputerTransferRequest transfer,
        Computer computer)
    {
        var approverIds = step.Approvers.Any()
            ? step.Approvers.Select(a => a.UserId).ToList()
            : await _context.TransferWorkflowStepApprovers
                .Where(a => a.StepId == step.Id)
                .Select(a => a.UserId)
                .ToListAsync();

        var message = $"{computer.AssetCode} компьютер дээр '{step.Name}' алхмын зөвшөөрөл шаардлагатай";
        foreach (var uid in approverIds)
        {
            await _notifications.CreateAsync(
                recipientId: uid,
                title: "Шинэ батлах хүсэлт",
                message: message,
                type: "ComputerTransfer.PendingApproval",
                relatedTransferId: transfer.Id);
        }
    }

    private async Task NotifyRejectionAsync(ComputerTransferRequest transfer, string reason)
    {
        var msg = $"{transfer.Computer.AssetCode} компьютерийн шилжүүлэг татгалзагдлаа: {reason}";
        await _notifications.CreateAsync(
            recipientId: transfer.RequestedByUserId,
            title: "Шилжүүлэг татгалзагдлаа",
            message: msg,
            type: "ComputerTransfer.Rejected",
            relatedTransferId: transfer.Id);
        if (transfer.RequestedByUserId != transfer.FromUserId)
        {
            await _notifications.CreateAsync(
                recipientId: transfer.FromUserId,
                title: "Шилжүүлэг татгалзагдлаа",
                message: msg,
                type: "ComputerTransfer.Rejected",
                relatedTransferId: transfer.Id);
        }
    }

    private async Task<TransferRequestResponse> BuildResponseAsync(ComputerTransferRequest transfer)
    {
        var steps = await _workflowService.LoadStepsForCompanyAsync(transfer.Computer.CompanyId, WorkflowType.Transfer);

        var approvalsByOrder = transfer.StepApprovals
            .Where(a => !(a.Note ?? "").StartsWith("ТАТГАЛЗСАН"))
            .GroupBy(a => a.StepOrder)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(a => a.ApprovedAt).First());

        var approverIds = steps.SelectMany(s => s.Approvers.Select(a => a.UserId)).Distinct().ToList();
        var approverUsers = await _context.Users
            .Where(u => approverIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FullName);

        var workflowSteps = steps.Select(s =>
        {
            var hasApproval = approvalsByOrder.TryGetValue(s.Order, out var approval);
            return new WorkflowStepProgress
            {
                Order = s.Order,
                Name = s.Name,
                ApproverUserIds = s.Approvers.Select(a => a.UserId).ToList(),
                ApproverNames = s.Approvers
                    .Select(a => approverUsers.GetValueOrDefault(a.UserId, "?"))
                    .ToList(),
                IsCompleted = hasApproval,
                IsCurrent = transfer.Status == TransferRequestStatus.PendingApproval
                    && transfer.CurrentStepIndex == s.Order,
                ApprovedByUserId = hasApproval ? approval!.ApprovedByUserId : null,
                ApprovedByName = hasApproval
                    ? approverUsers.GetValueOrDefault(approval!.ApprovedByUserId, null)
                    : null,
                ApprovedAt = hasApproval ? approval!.ApprovedAt : null,
                Note = hasApproval ? approval!.Note : null
            };
        }).ToList();

        return new TransferRequestResponse
        {
            Id = transfer.Id,
            ComputerId = transfer.ComputerId,
            AssetCode = transfer.Computer.AssetCode,
            ComputerLabel = transfer.Computer.Brand + " " + transfer.Computer.Model,
            FromUserId = transfer.FromUserId,
            FromUserName = transfer.FromUser.FullName,
            ToUserId = transfer.ToUserId,
            ToUserName = transfer.ToUser.FullName,
            RequestedByUserId = transfer.RequestedByUserId,
            RequestedByName = transfer.RequestedByUser.FullName,
            CurrentStepIndex = transfer.CurrentStepIndex,
            WorkflowSteps = workflowSteps,
            ReceiverActionAt = transfer.ReceiverActionAt,
            ReceiverNote = transfer.ReceiverNote,
            Status = transfer.Status.ToString(),
            Reason = transfer.Reason,
            CreatedAt = transfer.CreatedAt
        };
    }
}

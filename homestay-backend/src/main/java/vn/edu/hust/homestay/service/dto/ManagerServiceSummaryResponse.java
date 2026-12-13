package vn.edu.hust.homestay.service.dto;

import vn.edu.hust.homestay.media.dto.ManagerMediaResponse;
import vn.edu.hust.homestay.service.entity.Service;
import vn.edu.hust.homestay.service.entity.Service.ServiceStatus;

import java.util.List;

public record ManagerServiceSummaryResponse(
        Long id,
        String name,
        Long categoryId,
        String categoryName,
        String unit,
        Long unitPrice,
        String description,
        ServiceStatus status,
        String coverImageUrl,
        List<ManagerMediaResponse> media
) {
    public static ManagerServiceSummaryResponse from(Service service, String categoryName) {
        return from(service, categoryName, List.of());
    }

    public static ManagerServiceSummaryResponse from(
            Service service,
            String categoryName,
            List<ManagerMediaResponse> mediaList
    ) {
        List<ManagerMediaResponse> safeMedia = mediaList != null ? List.copyOf(mediaList) : List.of();
        String coverUrl = resolveCoverImageUrl(safeMedia);
        return new ManagerServiceSummaryResponse(
                service.getId(),
                service.getName(),
                service.getCategoryId(),
                categoryName != null ? categoryName : "Khác",
                service.getUnit(),
                service.getUnitPrice(),
                service.getDescription(),
                service.getStatus(),
                coverUrl,
                safeMedia
        );
    }

    private static String resolveCoverImageUrl(List<ManagerMediaResponse> mediaList) {
        if (mediaList.isEmpty()) {
            return null;
        }
        return mediaList.stream()
                .filter(m -> m.getMimeType() != null && m.getMimeType().startsWith("image/"))
                .map(ManagerMediaResponse::getUrl)
                .findFirst()
                .orElseGet(() -> mediaList.get(0).getUrl());
    }
}

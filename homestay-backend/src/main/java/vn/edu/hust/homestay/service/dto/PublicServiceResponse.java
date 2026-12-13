package vn.edu.hust.homestay.service.dto;

import vn.edu.hust.homestay.media.dto.MediaItemResponse;
import vn.edu.hust.homestay.service.entity.Service;

import java.util.List;

public record PublicServiceResponse(
        Long id,
        Long categoryId,
        String categoryName,
        String name,
        String unit,
        Long unitPrice,
        String description,
        String coverImageUrl,
        List<MediaItemResponse> media
) {
    public static PublicServiceResponse from(
            Service service,
            String categoryName,
            List<MediaItemResponse> mediaList
    ) {
        List<MediaItemResponse> safeMedia = mediaList != null ? List.copyOf(mediaList) : List.of();
        String coverUrl = resolveCoverImageUrl(safeMedia);
        return new PublicServiceResponse(
                service.getId(),
                service.getCategoryId(),
                categoryName != null ? categoryName : "Khác",
                service.getName(),
                service.getUnit(),
                service.getUnitPrice(),
                service.getDescription(),
                coverUrl,
                safeMedia
        );
    }

    public static PublicServiceResponse from(Service service, String categoryName) {
        return from(service, categoryName, List.of());
    }

    public static PublicServiceResponse from(Service service) {
        return from(service, "Khác", List.of());
    }

    private static String resolveCoverImageUrl(List<MediaItemResponse> mediaList) {
        if (mediaList.isEmpty()) {
            return null;
        }
        return mediaList.stream()
                .filter(m -> m.getMimeType() != null && m.getMimeType().startsWith("image/"))
                .map(MediaItemResponse::getUrl)
                .findFirst()
                .orElseGet(() -> mediaList.get(0).getUrl());
    }
}

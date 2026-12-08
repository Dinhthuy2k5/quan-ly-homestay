package vn.edu.hust.homestay.room.dto;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.Builder;
import lombok.Getter;
import vn.edu.hust.homestay.room.entity.RoomType;

import java.util.Collections;
import java.util.List;

/**
 * Mã API: API-PUB-ROOM-TYPE-01 (GET /public/homestays/{homestayId}/room-types)
 * Tên API: Danh sách loại phòng công khai của homestay (kèm danh sách tiện nghi dùng chung)
 * Ngày thực hiện: 17/10/2026
 */
@Getter
@Builder
public class RoomTypePublicResponse {
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private Long id;
    private Long homestayId;
    private String name;
    private String description;
    private List<String> amenities;

    public static RoomTypePublicResponse from(RoomType rt) {
        if (rt == null) return null;
        return RoomTypePublicResponse.builder()
                .id(rt.getId())
                .homestayId(rt.getHomestayId())
                .name(rt.getName())
                .description(rt.getDescription())
                .amenities(parseAmenities(rt.getAmenities()))
                .build();
    }

    public static List<String> parseAmenities(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            List<String> parsed = OBJECT_MAPPER.readValue(json, new TypeReference<>() {});
            return parsed == null ? Collections.emptyList() : parsed;
        } catch (Exception ignored) {
            return Collections.emptyList();
        }
    }
}

package repository;

import model.ConflictZone;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ConflictZoneRepository extends JpaRepository<ConflictZone, Long> {
    List<ConflictZone> findAllByOrderByLastUpdatedDescIdAsc();
}

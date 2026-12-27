package repository;

import model.ArmsDeal;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ArmsDealRepository extends JpaRepository<ArmsDeal, Long> {
}

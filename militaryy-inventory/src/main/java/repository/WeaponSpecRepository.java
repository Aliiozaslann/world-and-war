package repository;

import model.WeaponSpec;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface WeaponSpecRepository extends JpaRepository<WeaponSpec, String> {
}
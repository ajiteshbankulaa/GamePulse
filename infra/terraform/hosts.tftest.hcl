mock_provider "aws" {}
mock_provider "oci" {}

run "local_has_no_instances" {
  command = plan
  assert {
    condition     = length(aws_instance.analytics) + length(oci_core_instance.analytics) == 0
    error_message = "Local operation must use no cloud VM."
  }
}

run "aws_private_encrypted" {
  command = plan
  variables { target = "aws" }
  assert {
    condition     = length(oci_core_instance.analytics) == 0 && !aws_instance.analytics[0].associate_public_ip_address && aws_instance.analytics[0].root_block_device[0].encrypted && aws_instance.analytics[0].metadata_options[0].http_tokens == "required"
    error_message = "AWS host must be private and use encrypted storage and IMDSv2."
  }
}

run "oci_private_arm" {
  command = plan
  variables { target = "oci" }
  assert {
    condition     = length(aws_instance.analytics) == 0 && oci_core_instance.analytics[0].shape == "VM.Standard.A1.Flex" && oci_core_instance.analytics[0].shape_config[0].ocpus == 2 && oci_core_instance.analytics[0].shape_config[0].memory_in_gbs == 12 && oci_core_instance.analytics[0].create_vnic_details[0].assign_public_ip == "false" && oci_core_instance.analytics[0].source_details[0].boot_volume_size_in_gbs == "80"
    error_message = "Unexpected ARM host, storage or network exposure."
  }
}
